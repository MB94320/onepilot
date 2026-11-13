import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
function once(source, from, to) {
  if (source.split(from).length !== 2) throw new Error('MFA_PORT_SOURCE_DRIFT');
  return source.replace(from, to);
}
/** Mechanical port of the ONE acquired workflow; never executes SQL. */
export function productionRecoverySql({ database, authOrigin, retentionDays }) {
  if (!/^[a-z][a-z0-9_]{0,62}$/.test(database) || /(?:^|_)(qa|completion|dev|staging)(_|$)/.test(database)
    || !Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) throw new Error('MFA_PORT_CONFIGURATION_REQUIRED');
  const url = new URL(authOrigin);
  if (url.protocol !== 'https:' || url.origin !== authOrigin || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('MFA_PORT_ORIGIN_REQUIRED');
  let guard = read('supabase/migrations/20261021092030_p6one_mfa_recovery_guard_qa.sql');
  let workflow = read('supabase/migrations/20261021140738_p6one_mfa_recovery_workflow_v1_qa.sql');
  const provenance = createHash('sha256').update(guard + '\n' + workflow).digest('hex');
  if (provenance !== '6fdf5672d0432fc95bc421f0a3f520815573a0e2f9888ca335f715ff80adfb81') throw new Error('MFA_ACQUIRED_WORKFLOW_SOURCE_DRIFT_REVIEW_REQUIRED');
  guard = guard.slice(guard.indexOf('CREATE TABLE p6one_admin.mfa_recovery_quarantines'));
  workflow = workflow.slice(workflow.indexOf('CREATE TABLE p6one_admin.mfa_recovery_requests'));
  guard = guard.replaceAll("current_database() <> 'p6one_business_completion_20261012a'", 'NOT p6one_admin.mfa_recovery_deployment_valid()');
  guard = once(guard, 'DO $acl$', 'REVOKE ALL ON FUNCTION public.p6one_mfa_recovery_guard() FROM PUBLIC;\nDO $acl$');
  workflow = once(workflow, "IF current_database()='p6one_business_completion_20261012a' THEN v_delay:=interval '5 minutes'; END IF;", 'PERFORM p6one_admin.mfa_recovery_assert_deployment();');
  workflow = once(workflow, "IF current_database()<>'p6one_business_completion_20261012a' THEN RAISE EXCEPTION 'DENIED'; END IF;", 'PERFORM p6one_admin.mfa_recovery_assert_deployment();');
  workflow = once(workflow, "IF p_action='deployment' THEN RETURN jsonb_build_object('database',current_database(),'delay_seconds',extract(epoch FROM v_delay)); END IF;", "IF p_action='deployment' THEN RETURN p6one_admin.mfa_recovery_deployment_evidence(); END IF;\n IF p_action='operator_approve_fixture' THEN RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_NOT_AUTHORIZED'; END IF;");
  workflow = once(workflow, "IF current_database()<>'p6one_business_completion_20261012a' OR p_actor IS NOT NULL OR p_session IS NOT NULL", 'IF true OR p_actor IS NOT NULL OR p_session IS NOT NULL');
  workflow = once(workflow, "expires_at<=approved_at+interval '1 hour'", "expires_at<=approved_at+interval '26 hours'");
  workflow = once(workflow, "IF EXISTS(SELECT 1 FROM public.platform_superadmins WHERE user_id=p_actor) AND v_code IS NULL AND NOT EXISTS(\n   SELECT 1 FROM p6one_admin.mfa_founder_bootstrap_authorizations WHERE request_id=v_id AND subject_id=p_actor AND expires_at>v_now) THEN\n   RAISE EXCEPTION USING ERRCODE='PT403',MESSAGE='RECOVERY_PLATFORM_BOOTSTRAP_REQUIRED'; END IF;", '-- Founder may REQUEST independent review, never self-approve.');
  workflow = once(workflow, 'authority_method=v_request.authority_method,updated_at=v_now WHERE id=v_request.id;', "authority_method=v_request.authority_method,security_ready_at=v_now+v_delay,expires_at=v_now+v_delay+interval '1 hour',updated_at=v_now WHERE id=v_request.id;");
  workflow = once(workflow, 'INSERT INTO p6one_admin.mfa_recovery_requests(id,subject_id,tenant_id,state,reason,expires_at,security_ready_at,old_factor_ids,permissions_snapshot)',
    'INSERT INTO p6one_admin.mfa_recovery_requests(id,subject_id,tenant_id,state,reason,expires_at,security_ready_at,old_factor_ids,permissions_snapshot,requested_at)');
  workflow = once(workflow, "v_now+v_delay,v_old,p6one_admin.mfa_recovery_permissions_snapshot(p_actor)) RETURNING * INTO v_request;",
    "v_now+v_delay,v_old,p6one_admin.mfa_recovery_permissions_snapshot(p_actor),v_now) RETURNING * INTO v_request;");
  workflow = once(workflow, 'CREATE FUNCTION public.p6one_mfa_recovery_control(', 'CREATE FUNCTION p6one_admin.mfa_recovery_engine(');
  workflow = workflow.slice(0, workflow.indexOf('DO $$ BEGIN\n IF has_function_privilege'));
  workflow = workflow.replaceAll("'QA_FIXTURE_OPERATOR'", "'FIXTURE_DISABLED'");
  guard = guard.replaceAll('clock_timestamp()', 'p6one_admin.mfa_recovery_now()');
  workflow = workflow.replaceAll('clock_timestamp()', 'p6one_admin.mfa_recovery_now()');
  const settings = read('scripts/sql/mfa-production-settings.sql').replaceAll('__DATABASE__', database).replaceAll('__AUTH_ORIGIN__', authOrigin).replaceAll('__RETENTION_DAYS__', String(retentionDays));
  const sql = `-- Canonical workflow source SHA256 ${provenance}\nBEGIN;\nSET LOCAL lock_timeout='5s';\nSET LOCAL statement_timeout='60s';\n${settings}\n${guard}\n${workflow}\n${read('scripts/sql/mfa-production-hardening.sql')}\nCOMMIT;\n`;
  if (sql.includes('p6one_business_completion_20261012a') || sql.includes("interval '5 minutes'; END IF")) throw new Error('MFA_PORT_QA_BRANCH_REMAINING');
  return { sql, provenance };
}
