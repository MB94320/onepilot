-- Exact Finance Margins authority for source evidence, purchases, EBITDA and cost provenance.
-- Retain the source consumers, the existing journal, and every canonical object/action test.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION p6one_finance_closure.source_margins_authority_enabled() RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_margins_authority_enabled() FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION p6one_finance_closure.source_margins_allowed(p_tenant uuid,p_permission text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog SET row_security=off AS $body$
DECLARE v_actor uuid:=auth.uid(); v_employee uuid; v_decision jsonb;
 v_legacy_action text:=CASE WHEN p_permission='READ' THEN 'view' ELSE 'edit' END;
BEGIN
 IF p_permission IS NULL OR p_permission NOT IN ('READ','WRITE','APPROVE') THEN RETURN false; END IF;
 IF NOT p6one_finance_closure.source_margins_authority_enabled() THEN
  RETURN p6one_finance_period.scope_allowed(p_tenant,'finance.margins',v_legacy_action) IS TRUE;
 END IF;
 IF v_actor IS NULL OR p_tenant IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR public.is_organization_member(p_tenant) IS NOT TRUE OR public.p6one_authorize(p_tenant,'finance',p_permission) IS NOT TRUE
 THEN RETURN false; END IF;
 PERFORM p6one_session_read.require_active(true);

 v_decision:=public.p6one_authorization_decision(p_tenant,'finance',p_permission,'finance.margins',p_tenant);
 IF coalesce(v_decision->>'allowed','false')<>'true' AND v_decision->>'source' IS DISTINCT FROM 'scope'
 THEN RETURN false; END IF;
 v_employee:=public.current_hr_employee_id(p_tenant);
 IF EXISTS (
  SELECT FROM public.platform_access_grants g WHERE g.organization_id=p_tenant
   AND (g.user_id=v_actor OR g.employee_id=v_employee) AND g.module_key='finance'
   AND g.effect='deny' AND g.status='active' AND g.archived_at IS NULL AND g.suspended_at IS NULL
   AND g.starts_at<=statement_timestamp() AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
   AND (coalesce(cardinality(g.submodule_keys),0)=0 OR EXISTS (
     SELECT FROM unnest(g.submodule_keys) k WHERE lower(btrim(k))='finance.margins'
   ))
   AND (coalesce(cardinality(g.action_keys),0)=0 OR EXISTS (
     SELECT FROM unnest(g.action_keys) k WHERE lower(btrim(k)) IN (v_legacy_action,lower(p_permission))
   ))
 ) THEN RETURN false; END IF;

 IF v_decision->>'allowed'='true' AND EXISTS (
  SELECT FROM public.canonical_scope_registry WHERE scope_key='finance.margins' AND resource_bound
 ) THEN RETURN true; END IF;
 -- Legacy compatibility is limited to the exact established guard after canonical denials.
 RETURN p6one_finance_period.scope_allowed(p_tenant,'finance.margins',v_legacy_action) IS TRUE;
EXCEPTION WHEN insufficient_privilege THEN RETURN false;
END
$body$;
REVOKE ALL ON FUNCTION p6one_finance_closure.source_margins_allowed(uuid,text) FROM PUBLIC,anon,authenticated,service_role;

DO $changes$
DECLARE
 v_target record; v_source text; v_updated text;
 v_view text:=$a$p6one_finance_period.scope_allowed(p_tenant,'finance.margins','view')$a$;
 v_edit text:=$a$p6one_finance_period.scope_allowed(p_tenant,'finance.margins','edit')$a$;
 v_read text:=$a$p6one_finance_closure.source_margins_allowed(p_tenant,'READ')$a$;
 v_write text:=$a$p6one_finance_closure.source_margins_allowed(p_tenant,'WRITE')$a$;
 v_approve text:=$a$p6one_finance_closure.source_margins_allowed(p_tenant,'APPROVE')$a$;
BEGIN
 FOR v_target IN SELECT * FROM (VALUES
  ('p6one_finance_closure.source_evidence_right(uuid,uuid,uuid,text)','1eee7f014de097e88804e2eba8b321a1','ged',0,0),
  ('public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)','a04466675312392785a29388805c1a88','purchases',1,3),
  ('public.p6one_finance_operating_statement(uuid,date,text,integer,jsonb)','6217c090829e4b9a6bbca972c8eb357c','ebitda',2,2),
  ('public.p6one_finance_project_cost_sources(uuid,uuid,date)','f2529f01c4ae93b0898219455cb772dd','costs',1,0)
 ) entry(signature,digest,consumer,view_count,edit_count) LOOP
  v_source:=replace(pg_get_functiondef(to_regprocedure(v_target.signature)),chr(13),'');
  IF md5(v_source) IS DISTINCT FROM v_target.digest
   OR length(v_source)-length(replace(v_source,v_view,''))<>length(v_view)*v_target.view_count
   OR length(v_source)-length(replace(v_source,v_edit,''))<>length(v_edit)*v_target.edit_count
  THEN RAISE EXCEPTION 'FINANCE_SOURCE_AUTHORITY_PREDECESSOR %',v_target.signature; END IF;
  v_updated:=replace(v_source,v_view,v_read);
  IF v_target.consumer='ged' THEN
   v_updated:=replace(v_updated,$a$p6one_finance_period.scope_allowed(p_tenant,'finance.margins',CASE WHEN p_permission='READ' THEN 'view' ELSE 'edit' END)$a$,
     $a$p6one_finance_closure.source_margins_allowed(p_tenant,p_permission)$a$);
  ELSIF v_target.consumer IN ('purchases','ebitda') THEN
   v_updated:=replace(replace(v_updated,
     $a$public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE$a$||E'\n     AND '||v_edit,
     $a$public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE$a$||E'\n     AND '||v_approve),
     $a$public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE$a$||E'\n    AND '||v_edit,
     $a$public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE$a$||E'\n    AND '||v_write);
   IF v_target.consumer='ebitda' THEN
    v_updated:=replace(v_updated,
      $a$public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE$a$||E'\n  AND '||v_edit,
      $a$public.p6one_authorize(p_tenant,'finance','APPROVE') IS TRUE$a$||E'\n  AND '||v_approve);
    v_updated:=replace(v_updated,
      $a$public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE$a$||E'\n  AND '||v_edit,
      $a$public.p6one_authorize(p_tenant,'finance','WRITE') IS TRUE$a$||E'\n  AND '||v_write);
   ELSE
    v_updated:=replace(v_updated,'OR '||v_edit||' IS NOT TRUE',
     'OR p6one_finance_closure.source_margins_allowed(p_tenant,v_permission) IS NOT TRUE');
    v_updated:=replace(v_updated,$q$'lines',v_result$q$,$q$'lines',v_result,'locked',EXISTS (
     SELECT FROM p6one_finance_closure.journal_periods j WHERE j.organization_id=p_tenant AND j.month=p_month AND j.locked
    )$q$);
   END IF;
  END IF;
  IF v_updated=v_source OR strpos(v_updated,'p6one_finance_period.scope_allowed')<>0
  THEN RAISE EXCEPTION 'FINANCE_SOURCE_AUTHORITY_ANCHOR %',v_target.signature; END IF;
  EXECUTE v_updated;
 END LOOP;
END
$changes$;
COMMIT;
