-- Exact portfolio and work-package identity through the existing delegation engine.
-- No inherited project, sibling lot, task, cost, owner, or tenant-wide permission.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $verify$
BEGIN
 IF EXISTS(SELECT FROM (VALUES
   ('p6one_admin_access_delegation.business_object_contracts()','5e3bbd6b271b03bfc4c83c871f5fcaec'),
   ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','f1a3417db047890898a65e4ed3ccad2e'),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)','19b6e8daaaf9fc7f81552ee48da0d9e6'),
   ('p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)','5509ab360bb2aa964cbc2700e8add433'),
   ('p6one_admin_access_delegation.operate(uuid,text,uuid,text,text,text,text,uuid,timestamptz,timestamptz)','becc604117ddae40b485b4bfef9aea07'),
   ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)','9d24118e6d5ebcd06c4434f86085c208'),
   ('p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)','363f3c742516823e4f32ee87ad4026aa'),
   ('p6one_verified_tenant_admin.demo_scope_belongs(uuid,text,text,uuid)','3eb90f97711114b90096d55045f098b1'),
   ('p6one_verified_tenant_admin.demo_business_decision(uuid,text,text,text,uuid)','278a7c639a58b1488c9722b5bc834763')
 ) e(signature,body_hash) LEFT JOIN pg_proc f ON f.oid=to_regprocedure(e.signature)
 WHERE md5(f.prosrc) IS DISTINCT FROM e.body_hash OR f.proowner<>'postgres'::regrole)
 OR to_regprocedure('public.p6_project_object_summary(uuid,text,uuid)') IS NOT NULL
 OR NOT EXISTS(SELECT FROM public.canonical_scope_registry WHERE scope_key='lot' AND resource_bound)
 OR EXISTS(SELECT FROM public.canonical_scope_registry
           WHERE scope_key='portfolio' AND (fr_label,resource_bound) IS DISTINCT FROM ('Portefeuille'::text,true))
 OR (SELECT count(*) FROM pg_class c WHERE c.oid IN (
       'public.project_portfolios'::regclass,'public.project_work_packages'::regclass
     ) AND c.relrowsecurity AND NOT EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=c.oid AND p.polcmd IN ('r','*')))<>2
 THEN RAISE EXCEPTION 'ADM_PROJECT_OBJECTS_BASELINE_DRIFT'; END IF;
END
$verify$;

INSERT INTO public.canonical_scope_registry(scope_key,fr_label,resource_bound) VALUES ('portfolio','Portefeuille',true)
ON CONFLICT (scope_key) DO NOTHING;

-- A Project veto applies to the actual parent of a lot. Resolve future vetoes
-- at offer time as well, so the existing command cannot outlive one.
CREATE FUNCTION p6one_admin_access_delegation.lot_parent_deny_start(
 p_tenant uuid,p_lot uuid,p_user uuid,p_actions text[]
) RETURNS timestamptz LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $guard$
 SELECT min(g.starts_at) FROM public.project_work_packages lot
 JOIN public.project_projects project ON project.organization_id=lot.organization_id AND project.id=lot.project_id
 JOIN public.canonical_access_grants g ON g.organization_id=lot.organization_id
 WHERE lot.organization_id=p_tenant AND lot.id=p_lot AND g.user_id=p_user
   AND g.module_key='projects' AND g.permission_key=ANY(p_actions) AND g.effect='deny'
   AND g.scope_key='project' AND (g.scope_id IS NULL OR g.scope_id=project.id)
   AND g.revoked_at IS NULL AND (g.ends_at IS NULL OR g.ends_at>statement_timestamp())
$guard$;
REVOKE ALL ON FUNCTION p6one_admin_access_delegation.lot_parent_deny_start(uuid,uuid,uuid,text[])
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE c record; definition text;
BEGIN
 FOR c IN SELECT * FROM (VALUES
   ('p6one_admin_access_delegation.business_object_contracts()',
    $old$('supplier','commerce','READ','active_supplier',interval '2 hours',ARRAY['external','manager','member','user'])) c($old$,
    $new$('supplier','commerce','READ','active_supplier',interval '2 hours',ARRAY['external','manager','member','user']),
       ('portfolio','projects','READ','active_portfolio',interval '2 hours',ARRAY['external','manager','member','user']),
       ('lot','projects','READ','active_work_package',interval '2 hours',ARRAY['external','manager','member','user'])) c($new$),
   ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)',
    $old$ WHEN p_type='published_sales_order' THEN EXISTS ($old$,
    $new$ WHEN p_type='active_portfolio' THEN EXISTS (
  SELECT FROM public.project_portfolios p WHERE p.organization_id=p_tenant AND p.id=p_object AND p.status='active'
 )
 WHEN p_type='active_work_package' THEN EXISTS (
  SELECT FROM public.project_work_packages w JOIN public.project_projects p
    ON p.id=w.project_id AND p.organization_id=w.organization_id AND p.archived_at IS NULL
  WHERE w.organization_id=p_tenant AND w.id=p_object AND w.status IN ('planned','active','on_hold','completed')
 )
 WHEN p_type='published_sales_order' THEN EXISTS ($new$),
   ('p6one_admin_access_delegation.lock_business_object(uuid,text,uuid)',
    $old$ WHEN 'published_sales_order' THEN$old$,
    $new$ WHEN 'active_portfolio' THEN
  PERFORM FROM public.project_portfolios p WHERE p.organization_id=p_tenant AND p.id=p_object AND p.status='active' FOR SHARE;
 WHEN 'active_work_package' THEN
  PERFORM FROM public.project_work_packages w JOIN public.project_projects p
    ON p.id=w.project_id AND p.organization_id=w.organization_id AND p.archived_at IS NULL
  WHERE w.organization_id=p_tenant AND w.id=p_object AND w.status IN ('planned','active','on_hold','completed')
  FOR SHARE OF w,p;
 WHEN 'published_sales_order' THEN$new$),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
    $old$'published_sales_order','active_client','active_supplier'$old$,
    $new$'published_sales_order','active_client','active_supplier','active_portfolio','active_work_package'$new$),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
    $old$lower(btrim(g.module_key))='commerce'$old$,
    $new$lower(btrim(g.module_key))=CASE WHEN p_type IN ('active_portfolio','active_work_package') THEN 'projects' ELSE 'commerce' END$new$),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
    $old$lower(btrim(entry.key))=ANY(CASE p_type WHEN 'published_sales_order' THEN ARRAY['commandes']
     ELSE ARRAY['tiers','organisations & contacts','organizations & contacts'] END)$old$,
    $new$lower(btrim(entry.key))=ANY(CASE p_type WHEN 'published_sales_order' THEN ARRAY['commandes']
     WHEN 'active_portfolio' THEN ARRAY['portefeuille projets']
     WHEN 'active_work_package' THEN ARRAY['planification','portefeuille projets']
     ELSE ARRAY['tiers','organisations & contacts','organizations & contacts'] END)$new$),
   ('p6one_admin_access_delegation.business_object_veto(uuid,text,uuid)',
    $old$lower(btrim(k))=ANY(CASE p_type WHEN 'published_sales_order' THEN ARRAY['commandes']
     ELSE ARRAY['tiers','organisations & contacts','organizations & contacts'] END)$old$,
    $new$lower(btrim(k))=ANY(CASE p_type WHEN 'published_sales_order' THEN ARRAY['commandes']
     WHEN 'active_portfolio' THEN ARRAY['portefeuille projets']
     WHEN 'active_work_package' THEN ARRAY['planification','portefeuille projets']
     ELSE ARRAY['tiers','organisations & contacts','organizations & contacts'] END)$new$),
   ('p6one_verified_tenant_admin.demo_scope_belongs(uuid,text,text,uuid)',
    $old$   WHEN 'lot' THEN EXISTS ($old$,
    $new$   WHEN 'portfolio' THEN p_module='projects'
     AND p6one_admin_access_delegation.business_object_exists(p_tenant,'active_portfolio',p_object)
   WHEN 'lot' THEN EXISTS ($new$),
   ('p6one_verified_tenant_admin.demo_business_decision(uuid,text,text,text,uuid)',
    $old$ IF NOT p6one_verified_tenant_admin.demo_scope_belongs(p_tenant,p_module,v_object_scope,p_object) THEN$old$,
    $new$ IF p_scope='portfolio' AND p_permission NOT IN ('READ','SHARE') THEN
   RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','scope');
 END IF;
 IF NOT p6one_verified_tenant_admin.demo_scope_belongs(p_tenant,p_module,v_object_scope,p_object) THEN$new$),
   ('p6one_admin_access_delegation.business_object_offer_cap(uuid,uuid,text,uuid,uuid)',
    $old$RETURN least(v_now+v_contract.lifetime,v_actor_end,v_recipient_end,v_independent_end,v_next_window);$old$,
    $new$RETURN least(v_now+v_contract.lifetime,v_actor_end,v_recipient_end,v_independent_end,v_next_window,
   CASE WHEN v_contract.object_type='active_work_package' THEN least(
     p6one_admin_access_delegation.lot_parent_deny_start(p_tenant,p_scope_id,v_actor,ARRAY['READ','SHARE']),
     p6one_admin_access_delegation.lot_parent_deny_start(p_tenant,p_scope_id,p_recipient,ARRAY['READ'])
   ) END);$new$),
   ('p6one_admin_access_delegation.exact_authority(uuid,text,text,text,uuid)',
    $old$ RETURN 'exact_delegation';$old$,
    $new$ IF v_business_scope AND v_business_contract.object_type='active_work_package'
   AND p6one_admin_access_delegation.lot_parent_deny_start(p_tenant,p_object,v_actor,ARRAY['READ'])<=v_now
 THEN RETURN 'explicit_deny'; END IF;
 RETURN 'exact_delegation';$new$)
 ) edits(signature,before_text,after_text)
 LOOP
   definition:=pg_get_functiondef(c.signature::regprocedure);
   IF cardinality(string_to_array(definition,c.before_text)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_PROJECT_OBJECTS_ANCHOR_DRIFT %',c.signature; END IF;
   EXECUTE replace(definition,c.before_text,c.after_text);
 END LOOP;
END
$patch$;

CREATE FUNCTION p6one_delivery.project_object_summary(p_tenant uuid,p_scope text,p_object uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $summary$
DECLARE
 v_type text;
 v_code text;
 v_name text;
 v_status text;
BEGIN
 IF p_scope IS NULL OR p_scope NOT IN ('portfolio','lot') THEN
  RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT c.object_type INTO v_type FROM p6one_admin_access_delegation.business_object_contracts() c
 WHERE c.scope_key=p_scope AND c.module_key='projects' AND c.permission_key='READ';
 IF NOT FOUND OR auth.uid() IS NULL OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2'
  OR p6one_session_read.require_active(true) IS NULL
  OR p6one_admin_access_delegation.business_object_exists(p_tenant,v_type,p_object) IS NOT TRUE
  OR p6one_admin_access_delegation.business_object_veto(p_tenant,v_type,auth.uid())
  OR public.p6one_authorize(p_tenant,'projects','READ',p_scope,p_object) IS NOT TRUE
  OR p6one_admin_access_delegation.exact_authority(p_tenant,'projects','READ',p_scope,p_object)
     IS DISTINCT FROM 'exact_delegation'
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;

 IF p_scope='portfolio' THEN
  SELECT p.code,p.name,p.status INTO v_code,v_name,v_status FROM public.project_portfolios p
  WHERE p.organization_id=p_tenant AND p.id=p_object;
 ELSE
  SELECT w.code,w.name,w.status INTO v_code,v_name,v_status FROM public.project_work_packages w
  WHERE w.organization_id=p_tenant AND w.id=p_object;
 END IF;
 IF NOT FOUND OR nullif(btrim(v_code),'') IS NULL OR length(v_code)>150
   OR nullif(btrim(v_name),'') IS NULL OR length(v_name)>500
 THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('organizationId',p_tenant,'id',p_object,'scope',p_scope,
                           'code',v_code,'name',v_name,'status',v_status);
END
$summary$;
REVOKE ALL ON FUNCTION p6one_delivery.project_object_summary(uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION p6one_delivery.project_object_summary(uuid,text,uuid) TO authenticated;

CREATE FUNCTION public.p6_project_object_summary(p_tenant uuid,p_scope text,p_object uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $api$
 SELECT p6one_delivery.project_object_summary(p_tenant,p_scope,p_object)
$api$;
REVOKE ALL ON FUNCTION public.p6_project_object_summary(uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6_project_object_summary(uuid,text,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
