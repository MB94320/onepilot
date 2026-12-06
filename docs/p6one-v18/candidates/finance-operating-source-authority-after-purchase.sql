-- Run after finance-purchase-project-authority.sql; keep its purchase authorization intact.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION p6one_finance_closure.operating_author_allowed(p_tenant uuid,p_permission text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE v_actor uuid:=auth.uid(); v_employee uuid; v_exact text;
 v_action text:=CASE WHEN p_permission='READ' THEN 'view' ELSE 'edit' END;
BEGIN
 IF NOT p6one_finance_closure.operating_author_delegate_enabled() OR p_permission NOT IN ('READ','WRITE') THEN
  RETURN p6one_finance_closure.source_margins_allowed(p_tenant,p_permission);
 END IF;
 IF v_actor IS NULL OR p_tenant IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR public.is_organization_member(p_tenant) IS NOT TRUE OR public.p6one_authorize(p_tenant,'finance',p_permission) IS NOT TRUE
 THEN RETURN false; END IF;
 PERFORM p6one_session_read.require_active(true);
 v_exact:=p6one_admin_access_delegation.exact_authority(p_tenant,'finance',p_permission,'finance.operating_statement',p_tenant);
 IF v_exact IN ('explicit_deny','consumer_guard') OR EXISTS (
  SELECT FROM public.canonical_access_grants g WHERE g.organization_id=p_tenant AND g.user_id=v_actor
   AND g.module_key='finance' AND g.effect='deny' AND g.permission_key IN ('READ',p_permission)
   AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   AND g.scope_key IN ('tenant','finance.margins','finance.operating_statement')
   AND (g.scope_id IS NULL OR g.scope_id=p_tenant)
 ) THEN RETURN false; END IF;
 v_employee:=public.current_hr_employee_id(p_tenant);
 IF EXISTS (
  SELECT FROM public.platform_access_grants g WHERE g.organization_id=p_tenant
   AND (g.user_id=v_actor OR g.employee_id=v_employee) AND g.module_key='finance'
   AND g.effect='deny' AND g.status='active' AND g.archived_at IS NULL AND g.suspended_at IS NULL
   AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
     SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k)) IN ('finance.margins','finance.operating_statement')
   ))
   AND (coalesce(cardinality(g.action_keys),0)=0 OR EXISTS (
     SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k)) IN ('view','read',v_action,lower(p_permission))
   ))
 ) THEN RETURN false; END IF;
 RETURN v_exact IS NOT DISTINCT FROM 'exact_delegation'
  OR p6one_finance_closure.source_margins_allowed(p_tenant,p_permission);
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.operating_author_allowed(uuid,text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.source_intake_actor_allowed(p_tenant uuid,p_project uuid,p_supplier uuid,p_permission text,p_category text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT CASE WHEN p_category='operating_statement' AND p_permission IN ('READ','WRITE')
 THEN p_project IS NULL AND p_supplier IS NULL AND p6one_finance_closure.operating_author_allowed(p_tenant,p_permission)
 ELSE p6one_finance_closure.source_evidence_right(p_tenant,p_project,p_supplier,p_permission) END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_intake_actor_allowed(uuid,uuid,uuid,text,text)
 FROM PUBLIC,anon,authenticated,service_role;

DO $changes$
DECLARE v_target record; v_source text; v_updated text;
 v_intake text:=$r$p6one_finance_closure\.source_evidence_right\(([^()]*)\)$r$;
BEGIN
 FOR v_target IN SELECT * FROM (VALUES
 ('p6one_finance_closure.source_evidence_slot(uuid,uuid,text,text,text)','45abaa04bbecce0846a96dbaa2f1fcb0','slot'),
 ('p6one_finance_closure.source_evidence_view(p6one_finance_closure.source_evidence)','6c2879b907efa56fe63d0b699ea28685','view'),
 ('public.p6one_finance_source_evidence(uuid,text,text,date,uuid,jsonb,text)','05f7db3ebdafc08edc4077c023588ed3','command'),
 ('public.p6one_finance_operating_statement(uuid,date,text,integer,jsonb)','a864fed37af365cb0dbc30e3be3ff3ad','statement')
 ) entry(signature,digest,kind) LOOP
  v_source:=replace(pg_get_functiondef(to_regprocedure(v_target.signature)),chr(13),'');
  IF md5(v_source) IS DISTINCT FROM v_target.digest
  THEN RAISE EXCEPTION 'FINANCE_OPERATING_AUTHORITY_PREDECESSOR %',v_target.signature; END IF;
  v_updated:=CASE v_target.kind
   WHEN 'slot' THEN regexp_replace(v_source,v_intake,$r$p6one_finance_closure.source_intake_actor_allowed(\1,s.category)$r$,'g')
   WHEN 'view' THEN regexp_replace(v_source,v_intake,$r$p6one_finance_closure.source_intake_actor_allowed(\1,p_row.category)$r$,'g')
   WHEN 'command' THEN regexp_replace(v_source,v_intake,$r$p6one_finance_closure.source_intake_actor_allowed(\1,p_category)$r$,'g')
   WHEN 'statement' THEN regexp_replace(v_source,
    $r$p6one_finance_closure\.source_margins_allowed\(p_tenant,('READ'|'WRITE')\)$r$,
    $r$p6one_finance_closure.operating_author_allowed(p_tenant,\1)$r$,'g') END;
  IF v_updated IS NOT DISTINCT FROM v_source OR (v_target.kind IN ('slot','view','command') AND strpos(v_updated,'source_evidence_right(')<>0)
  THEN RAISE EXCEPTION 'FINANCE_OPERATING_AUTHORITY_ANCHOR %',v_target.signature; END IF;
  EXECUTE v_updated;
 END LOOP;
END
$changes$;
COMMIT;
