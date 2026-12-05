-- The team identifier is the existing active manager employee identifier.
-- This resolves membership only. It does not publish an absence cohort or expose a roster.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $team$
DECLARE v_row record; v_proc oid; v_body text; v_definition text;
BEGIN
 IF NOT EXISTS (
   SELECT FROM public.canonical_scope_registry
   WHERE scope_key='team' AND resource_bound AND fr_label='Équipe du manager'
 ) THEN RAISE EXCEPTION 'ADM_MANAGER_TEAM_SCOPE_CATALOGUE_DRIFT'; END IF;
 FOR v_row IN SELECT * FROM (VALUES
   ('p6one_admin_access_delegation.business_object_exists(uuid,text,uuid)','389ace512525f4333a999b2eccd3578a','8ecd43a1bea352ec7d45c18ad77b090c',
   $before$ WHEN p_type='active_manager_team' THEN EXISTS (
  SELECT FROM public.hr_employees m
  WHERE m.organization_id=p_tenant AND m.id=p_object AND m.is_active
    AND EXISTS (
      SELECT FROM public.hr_employees e
      WHERE e.organization_id=m.organization_id AND e.manager_employee_id=m.id
        AND e.id<>m.id AND e.is_active
    )
 )
 WHEN p_type='published_sales_order' THEN EXISTS ($before$,
   $after$ WHEN p_type='published_sales_order' THEN EXISTS ($after$),
  ('p6one_verified_tenant_admin.demo_scope_belongs(uuid,text,text,uuid)','c2b84d618a31ac4949d85b48798aa6d9','d97feae7a1cabf3e7b8e6eaed95db37a',
   $before$   WHEN 'team' THEN p_module='resources'
     AND p6one_admin_access_delegation.business_object_exists(p_tenant,'active_manager_team',p_object)
   WHEN 'lot' THEN EXISTS ($before$,
   $after$   WHEN 'lot' THEN EXISTS ($after$),
  ('p6one_verified_tenant_admin.demo_business_decision(uuid,text,text,text,uuid)','fb0d3c9c722bab7f50dcdbfadde6de53','8b41e03ca3326f711eea6286c5af3842',
   $before$ IF p_scope='team' AND (p_module IS DISTINCT FROM 'resources' OR p_permission IS DISTINCT FROM 'READ') THEN
   RETURN jsonb_build_object('allowed',false,'code','GRANT_DENIED','source','scope');
 END IF;
 IF NOT p6one_verified_tenant_admin.demo_scope_belongs(p_tenant,p_module,v_object_scope,p_object) THEN$before$,
   $after$ IF NOT p6one_verified_tenant_admin.demo_scope_belongs(p_tenant,p_module,v_object_scope,p_object) THEN$after$)
 ) AS edits(signature,before_hash,after_hash,before_text,after_text)
 LOOP
   v_proc:=to_regprocedure(v_row.signature);
   SELECT p.prosrc INTO v_body FROM pg_proc p
    WHERE p.oid=v_proc AND p.proowner='postgres'::regrole;
   IF md5(v_body) IS DISTINCT FROM v_row.before_hash
   THEN RAISE EXCEPTION 'ADM_MANAGER_TEAM_SCOPE_BASELINE_DRIFT %',v_row.signature; END IF;
   v_definition:=pg_get_functiondef(v_proc);
   IF cardinality(string_to_array(v_definition,v_row.before_text)) IS DISTINCT FROM 2
   THEN RAISE EXCEPTION 'ADM_MANAGER_TEAM_SCOPE_ANCHOR_DRIFT %',v_row.signature; END IF;
   EXECUTE replace(v_definition,v_row.before_text,v_row.after_text);
   SELECT p.prosrc INTO v_body FROM pg_proc p WHERE p.oid=v_proc;
   IF md5(v_body) IS DISTINCT FROM v_row.after_hash
   THEN RAISE EXCEPTION 'ADM_MANAGER_TEAM_SCOPE_RESULT_DRIFT %',v_row.signature; END IF;
 END LOOP;
END $team$;
-- Stop rather than orphan any later team-scoped grant.
DO $guard$
BEGIN
 IF EXISTS (SELECT FROM public.canonical_access_grants WHERE scope_key='team')
 THEN RAISE EXCEPTION 'ADM_MANAGER_TEAM_SCOPE_HAS_GRANTS'; END IF;
END $guard$;
DELETE FROM public.canonical_scope_registry
 WHERE scope_key='team' AND resource_bound AND fr_label='Équipe du manager';
COMMIT;
