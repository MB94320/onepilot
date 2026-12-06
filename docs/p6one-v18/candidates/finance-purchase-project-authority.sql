-- Resolve supplier cut-off access through the existing Finance Margins project contract.
BEGIN;
SET LOCAL lock_timeout='3s';

CREATE FUNCTION p6one_finance_closure.purchase_project_offer_enabled()
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT true $$;

CREATE FUNCTION p6one_finance_closure.purchase_project_offer(p_tenant uuid,p_project uuid,p_permission text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT p6one_finance_closure.purchase_project_offer_enabled()
  AND p_project IS NOT NULL AND p_permission IN ('READ','WRITE','APPROVE')
  AND p6one_session_read.require_active(true) IS NOT NULL
  AND public.p6one_authorization_decision(p_tenant,'finance',p_permission,'finance.margins',p_tenant)->>'source' IN ('scope','grant','role','founder_demo_tenant','exact_delegation')
  AND p6one_finance_period.budget_project_allowed(p_tenant,p_project,CASE p_permission WHEN 'READ' THEN 'view' WHEN 'WRITE' THEN 'edit' WHEN 'APPROVE' THEN 'approve' END)
  AND EXISTS (
   SELECT FROM public.canonical_access_grants g
   WHERE g.organization_id=p_tenant AND g.user_id=auth.uid() AND g.created_by<>auth.uid()
    AND g.module_key='finance' AND g.permission_key=p_permission AND g.scope_key='finance.margins'
    AND g.scope_id=p_project AND g.effect='allow' AND g.revoked_at IS NULL
    AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()
    AND p6one_admin_access_delegation.project_submodule_membership(p_tenant,g.id,g.user_id,g.module_key,g.scope_key,p_project)
  )
$body$;

CREATE FUNCTION p6one_finance_closure.purchase_intake_available(p_tenant uuid,p_permission text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT EXISTS (
  SELECT FROM public.canonical_access_grants g
  WHERE g.organization_id=p_tenant AND g.user_id=auth.uid()
   AND g.module_key='finance' AND g.scope_key='finance.margins' AND g.permission_key=p_permission
   AND g.effect='allow' AND g.revoked_at IS NULL AND g.starts_at<=statement_timestamp() AND g.ends_at>statement_timestamp()
   AND p6one_finance_closure.purchase_project_offer(p_tenant,g.scope_id,'READ')
   AND p6one_finance_closure.purchase_project_offer(p_tenant,g.scope_id,p_permission)
 )
$body$;

CREATE FUNCTION p6one_finance_closure.purchase_intake_pair(p_tenant uuid,p_project uuid,p_supplier uuid,p_permission text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $body$
 SELECT coalesce(
  (p6one_finance_closure.source_margins_allowed(p_tenant,'READ') AND p6one_finance_closure.source_margins_allowed(p_tenant,p_permission)
   AND p6one_finance_closure.purchase_project_access(p_tenant,p_project,p_supplier,p_permission))
  OR (p6one_finance_closure.purchase_project_offer(p_tenant,p_project,'READ')
   AND p6one_finance_closure.purchase_project_offer(p_tenant,p_project,p_permission)
   AND EXISTS(SELECT FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project AND p.archived_at IS NULL)
   AND EXISTS(SELECT FROM public.external_organizations s WHERE s.organization_id=p_tenant AND s.id=p_supplier
     AND s.status='ACTIVE' AND 'supplier'=ANY(s.roles))
   AND public.p6one_authorize(p_tenant,'projects','READ','project',p_project)
   AND public.p6one_authorize(p_tenant,'commerce','READ','supplier',p_supplier)),false)
$body$;

REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_project_offer_enabled(),
 p6one_finance_closure.purchase_project_offer(uuid,uuid,text),
 p6one_finance_closure.purchase_intake_available(uuid,text),
 p6one_finance_closure.purchase_intake_pair(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE item record; target text; previous text;
BEGIN
 IF md5(replace(pg_get_functiondef('p6one_finance_period.budget_project_allowed(uuid,uuid,text)'::regprocedure),chr(13),'')) IS DISTINCT FROM '07cdfe35f25705c642cd9e7265e623b3'
 THEN RAISE EXCEPTION 'FINANCE_PURCHASE_PROJECT_CONTRACT'; END IF;
 FOR item IN SELECT * FROM (VALUES
  (1,'p6one_finance_closure.purchase_line_visible(p6one_finance_closure.purchase_lines,text)','b39d4314aa77bd9b6966589d011288cb',$a$p6one_finance_closure.purchase_line_visible($a$,$a$p6one_finance_closure.purchase_intake_line_visible($a$,1),
  (2,'p6one_finance_closure.purchase_line_visible(p6one_finance_closure.purchase_lines,text)','b39d4314aa77bd9b6966589d011288cb',$a$p6one_finance_closure.purchase_project_access($a$,$a$p6one_finance_closure.purchase_intake_pair($a$,1),
  (3,'p6one_finance_closure.source_evidence_right(uuid,uuid,uuid,text)','9df16b205fdd19321a90c8edc056accc',$a$ OR p6one_finance_closure.source_margins_allowed(p_tenant,p_permission) IS NOT TRUE$a$,$a$$a$,1),
  (4,'p6one_finance_closure.source_evidence_right(uuid,uuid,uuid,text)','9df16b205fdd19321a90c8edc056accc',$a$ RETURN (p_project IS NULL AND p_supplier IS NULL)
  OR (p_project IS NOT NULL AND p_supplier IS NOT NULL
       AND p6one_finance_closure.purchase_project_access(p_tenant,p_project,p_supplier,p_permission) IS TRUE);$a$,$a$ RETURN CASE WHEN p_project IS NULL AND p_supplier IS NULL
  THEN p6one_finance_closure.source_margins_allowed(p_tenant,p_permission)
  ELSE p6one_finance_closure.purchase_intake_pair(p_tenant,p_project,p_supplier,p_permission) END;$a$,1),
  (5,'public.p6one_finance_source_evidence(uuid,text,text,date,uuid,jsonb,text)','495a4af160f2b6296865864f036a4395',$a$ IF p6one_finance_closure.source_evidence_right(p_tenant,NULL,NULL,'READ') IS NOT TRUE$a$,$a$ IF (p6one_finance_closure.source_evidence_right(p_tenant,NULL,NULL,'READ') IS NOT TRUE
   AND (v_ebitda OR NOT p6one_finance_closure.purchase_intake_available(p_tenant,'READ')))$a$,1),
  (6,'public.p6one_finance_source_evidence(uuid,text,text,date,uuid,jsonb,text)','495a4af160f2b6296865864f036a4395',$a$    AND p6one_finance_closure.source_evidence_right(p_tenant,NULL,NULL,'WRITE')$a$,$a$    AND (p6one_finance_closure.source_evidence_right(p_tenant,NULL,NULL,'WRITE')
      OR (NOT v_ebitda AND p6one_finance_closure.purchase_intake_available(p_tenant,'WRITE')))$a$,1),
  (7,'public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)','11f1894a9bfb5abcbc6b1fc337527317',$a$ OR p6one_finance_closure.source_margins_allowed(p_tenant,'READ') IS NOT TRUE$a$,$a$ OR (p6one_finance_closure.source_margins_allowed(p_tenant,'READ') IS NOT TRUE
      AND NOT p6one_finance_closure.purchase_intake_available(p_tenant,'READ'))$a$,1),
  (8,'public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)','11f1894a9bfb5abcbc6b1fc337527317',$a$     AND p6one_finance_closure.source_margins_allowed(p_tenant,'APPROVE') IS TRUE
$a$,$a$$a$,1),
  (9,'public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)','11f1894a9bfb5abcbc6b1fc337527317',$a$p6one_finance_closure.purchase_line_visible($a$,$a$p6one_finance_closure.purchase_intake_line_visible($a$,3),
  (10,'public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)','11f1894a9bfb5abcbc6b1fc337527317',$a$    AND p6one_finance_closure.source_margins_allowed(p_tenant,'WRITE') IS TRUE,$a$,$a$    AND (p6one_finance_closure.source_margins_allowed(p_tenant,'WRITE') IS TRUE
         OR p6one_finance_closure.purchase_intake_available(p_tenant,'WRITE')),$a$,1),
  (11,'public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)','11f1894a9bfb5abcbc6b1fc337527317',$a$ OR p6one_finance_closure.source_margins_allowed(p_tenant,v_permission) IS NOT TRUE
$a$,$a$$a$,1),
  (12,'public.p6one_finance_purchase_cutoff(uuid,date,text,jsonb,uuid)','11f1894a9bfb5abcbc6b1fc337527317',$a$p6one_finance_closure.purchase_project_access($a$,$a$p6one_finance_closure.purchase_intake_pair($a$,1),
  (13,'p6one_finance_closure.purchase_author_reference_allowed(uuid,date,uuid,uuid,text,uuid,uuid,text,text)','40f42708d2853b1c23511bed13f6a1ae',$a$ OR p6one_finance_closure.source_margins_allowed(p_tenant,'WRITE') IS NOT TRUE
$a$,$a$$a$,1),
  (14,'p6one_finance_closure.purchase_author_reference_allowed(uuid,date,uuid,uuid,text,uuid,uuid,text,text)','40f42708d2853b1c23511bed13f6a1ae',$a$p6one_finance_closure.purchase_project_access($a$,$a$p6one_finance_closure.purchase_intake_pair($a$,1)
 ) d(ordinal,signature,digest,anchor,replacement,occurrences) ORDER BY ordinal
 LOOP
  IF target IS DISTINCT FROM item.signature THEN
   IF target IS NOT NULL THEN EXECUTE previous; END IF;
   target:=item.signature;
   previous:=replace(pg_get_functiondef(to_regprocedure(target)),chr(13),'');
   IF md5(previous) IS DISTINCT FROM item.digest THEN RAISE EXCEPTION 'FINANCE_PURCHASE_PROJECT_PREDECESSOR %',target; END IF;
  END IF;
  IF length(previous)-length(replace(previous,item.anchor,''))<>length(item.anchor)*item.occurrences
  THEN RAISE EXCEPTION 'FINANCE_PURCHASE_PROJECT_ANCHOR %',target; END IF;
  previous:=replace(previous,item.anchor,item.replacement);
 END LOOP;
 EXECUTE previous;
END
$patch$;

REVOKE ALL ON FUNCTION p6one_finance_closure.purchase_intake_line_visible(p6one_finance_closure.purchase_lines,text)
 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
