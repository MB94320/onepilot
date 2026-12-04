-- A two-party support mandate for a synthetic company, recorded in the immutable audit ledger.
-- No membership, access grant, business data, or session is created or changed.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $preflight$
BEGIN
 IF to_regnamespace('p6one_admin_support_mandate') IS NOT NULL
 OR to_regprocedure('public.p6_admin_support_mandate(uuid,text)') IS NOT NULL
 OR to_regprocedure('public.p6_admin_support_mandate_command(uuid,text,text,uuid,text)') IS NOT NULL
 OR to_regprocedure('p6one_admin_organization_designation.require_session()') IS NULL
 OR to_regprocedure('p6one_admin_organization_designation.governed_company(uuid)') IS NULL
 OR to_regprocedure('p6one_admin_membership.require_authority(uuid)') IS NULL
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid=to_regclass('public.canonical_audit_events') AND relrowsecurity)
 OR EXISTS(SELECT FROM pg_policy WHERE polrelid=to_regclass('public.canonical_audit_events') AND polpermissive AND polcmd IN ('*','a','w','d'))
 OR NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid=to_regclass('public.canonical_audit_events')
   AND tgname='canonical_audit_immutable' AND tgenabled IN ('O','A'))
 OR has_table_privilege('anon','public.canonical_audit_events','TRUNCATE')
 OR has_table_privilege('authenticated','public.canonical_audit_events','TRUNCATE')
 OR has_table_privilege('service_role','public.canonical_audit_events','TRUNCATE')
 OR NOT EXISTS(SELECT FROM pg_roles WHERE rolname=current_user AND (rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'ADM_DEMO_SUPPORT_MANDATE_PREREQUISITES'; END IF;
END
$preflight$;

CREATE SCHEMA p6one_admin_support_mandate;
REVOKE ALL ON SCHEMA p6one_admin_support_mandate FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA p6one_admin_support_mandate TO authenticated;
CREATE INDEX canonical_admin_support_mandate_lookup_idx ON public.canonical_audit_events(organization_id,id DESC)
 WHERE target_type='support_mandate';

CREATE FUNCTION p6one_admin_support_mandate.require_party(p_tenant uuid,p_party text)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE v_actor uuid:=auth.uid(); v_session uuid;
BEGIN
 IF auth.jwt()->>'iss' IS DISTINCT FROM 'https://rstazhtzkfftspusooqc.supabase.co/auth/v1' OR p_tenant IS NULL
 THEN RAISE EXCEPTION 'SUPPORT_DEMO_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_party='platform' THEN
  v_session:=p6one_admin_organization_designation.require_session();
  IF NOT p6one_admin_organization_designation.governed_company(p_tenant)
  THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 ELSIF p_party='owner' THEN
  IF v_actor IS NULL OR public.is_platform_superadmin() IS NOT FALSE
   OR p6one_admin_membership.require_authority(p_tenant) IS DISTINCT FROM 'tenant_owner'
  THEN RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501'; END IF;
  v_session:=p6one_session_read.require_active(true);
  IF v_session IS NULL OR NOT EXISTS(SELECT FROM public.organizations o JOIN public.organization_members m
   ON m.organization_id=o.id AND m.user_id=o.owner_user_id
   WHERE o.id=p_tenant AND o.owner_user_id=v_actor AND o.type='company' AND o.slug ~ '^qa-[a-z0-9]+(-[a-z0-9]+)*$'
    AND m.role='owner' AND m.status='active' AND m.starts_at<=statement_timestamp() AND m.revoked_at IS NULL
    AND m.suspended_at IS NULL AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp()))
  THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 ELSE RAISE EXCEPTION 'ROLE_DENIED' USING ERRCODE='42501';
 END IF;
 RETURN v_session;
END
$fn$;

CREATE FUNCTION p6one_admin_support_mandate.snapshot(p_tenant uuid,p_party text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 WITH opened AS (
  SELECT e.target_id,e.actor_user_id,e.occurred_at,e.metadata
  FROM public.canonical_audit_events e WHERE e.organization_id=p_tenant AND e.target_type='support_mandate'
   AND e.target_id IS NOT NULL AND e.action_key='admin.support_mandate.requested' AND e.result='success'
   AND (p_party='owner' OR (p_party='platform' AND e.actor_user_id=auth.uid()))
  ORDER BY e.id DESC LIMIT 1
 ), latest AS (
  SELECT e.action_key,e.metadata FROM opened o JOIN public.canonical_audit_events e ON e.target_id=o.target_id
  WHERE e.organization_id=p_tenant AND e.target_type='support_mandate' AND e.result='success'
   AND e.action_key IN ('admin.support_mandate.requested','admin.support_mandate.approved','admin.support_mandate.declined',
    'admin.support_mandate.withdrawn','admin.support_mandate.revoked') ORDER BY e.id DESC LIMIT 1
 )
 SELECT jsonb_build_object('organization_id',p_tenant,'party',p_party,'mandate',(
  SELECT jsonb_build_object('id',o.target_id,'state',CASE
   WHEN l.action_key='admin.support_mandate.declined' THEN 'declined'
   WHEN l.action_key='admin.support_mandate.withdrawn' THEN 'withdrawn'
   WHEN l.action_key='admin.support_mandate.revoked' THEN 'revoked'
   WHEN o.occurred_at+interval '2 hours'<=statement_timestamp() THEN 'expired'
   WHEN l.action_key='admin.support_mandate.approved' THEN 'approved'
   ELSE 'pending' END,'requested_at',o.occurred_at,'expires_at',o.occurred_at+interval '2 hours',
   'reason',o.metadata->>'reason','decision_reason',CASE WHEN l.action_key<>'admin.support_mandate.requested' THEN l.metadata->>'reason' END)
  FROM opened o CROSS JOIN latest l))
$fn$;

CREATE FUNCTION p6one_admin_support_mandate.read_mandate(p_tenant uuid,p_party text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
BEGIN
 PERFORM p6one_admin_support_mandate.require_party(p_tenant,p_party);
 RETURN p6one_admin_support_mandate.snapshot(p_tenant,p_party);
END
$fn$;

CREATE FUNCTION p6one_admin_support_mandate.write_mandate(p_tenant uuid,p_party text,p_action text,p_request uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
 v_actor uuid:=auth.uid();
 v_session uuid;
 v_reason text:=btrim(coalesce(p_reason,''));
 v_snapshot jsonb;
 v_current jsonb;
 v_state text;
 v_latest text;
BEGIN
 PERFORM p6one_admin_support_mandate.require_party(p_tenant,p_party);
 IF p_request IS NULL OR length(v_reason) NOT BETWEEN 12 AND 500 OR p_action IS NULL
   OR (p_party='platform' AND p_action NOT IN ('request','withdraw'))
   OR (p_party='owner' AND p_action NOT IN ('approve','decline','revoke'))
 THEN RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin.support_mandate/'||p_tenant::text,0));
 v_session:=p6one_admin_support_mandate.require_party(p_tenant,p_party);
 v_snapshot:=p6one_admin_support_mandate.snapshot(p_tenant,p_party);
 v_current:=v_snapshot->'mandate'; v_state:=v_current->>'state';
 IF v_state IN ('pending','approved') AND (v_current->>'expires_at')::timestamptz<=clock_timestamp() THEN v_state:='expired'; END IF;
 v_latest:=CASE p_action WHEN 'request' THEN 'requested' WHEN 'approve' THEN 'approved' WHEN 'decline' THEN 'declined'
   WHEN 'withdraw' THEN 'withdrawn' ELSE 'revoked' END;

 IF p_action='request' THEN
  IF v_current->>'id'=p_request::text AND v_current->>'reason'=v_reason THEN RETURN v_snapshot; END IF;
  IF v_state IN ('pending','approved') OR EXISTS(SELECT FROM public.canonical_audit_events e WHERE e.organization_id=p_tenant
      AND e.target_id=p_request AND e.target_type='support_mandate' AND e.action_key='admin.support_mandate.requested')
  THEN RAISE EXCEPTION 'SUPPORT_MANDATE_CONFLICT' USING ERRCODE='40001'; END IF;
 ELSE
  IF v_current->>'id' IS DISTINCT FROM p_request::text THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='P0002'; END IF;
  IF v_state=v_latest AND v_current->>'decision_reason'=v_reason AND EXISTS(SELECT FROM public.canonical_audit_events e
       WHERE e.organization_id=p_tenant AND e.target_id=p_request AND e.target_type='support_mandate'
       AND e.actor_user_id=v_actor AND e.action_key='admin.support_mandate.'||v_latest AND e.result='success') THEN RETURN v_snapshot; END IF;
  IF (p_action='withdraw' AND v_state NOT IN ('pending','approved'))
   OR (p_action IN ('approve','decline') AND v_state<>'pending') OR (p_action='revoke' AND v_state<>'approved')
  THEN RAISE EXCEPTION 'SUPPORT_MANDATE_CONFLICT' USING ERRCODE='40001'; END IF;
 END IF;

 INSERT INTO public.canonical_audit_events(actor_user_id,organization_id,action_key,target_type,target_id,result,metadata,occurred_at)
 VALUES(v_actor,p_tenant,'admin.support_mandate.'||v_latest,'support_mandate',p_request,'success',
   jsonb_build_object('authority_source',CASE p_party WHEN 'platform' THEN 'platform_superadmin' ELSE 'tenant_owner' END,
      'session_id',v_session,'scope','administrative_access_diagnosis','previous_state',v_state,'reason',v_reason),clock_timestamp());
 RETURN p6one_admin_support_mandate.snapshot(p_tenant,p_party);
END
$fn$;

CREATE FUNCTION public.p6_admin_support_mandate(p_tenant uuid,p_party text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_support_mandate.read_mandate(p_tenant,p_party)
$fn$;
CREATE FUNCTION public.p6_admin_support_mandate_command(p_tenant uuid,p_party text,p_action text,p_request uuid,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT p6one_admin_support_mandate.write_mandate(p_tenant,p_party,p_action,p_request,p_reason)
$fn$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_admin_support_mandate FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p6_admin_support_mandate(uuid,text),public.p6_admin_support_mandate_command(uuid,text,text,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_admin_support_mandate.read_mandate(uuid,text),
 p6one_admin_support_mandate.write_mandate(uuid,text,text,uuid,text),public.p6_admin_support_mandate(uuid,text),
 public.p6_admin_support_mandate_command(uuid,text,text,uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
