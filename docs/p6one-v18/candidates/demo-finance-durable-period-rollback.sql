-- Disable only after all durable binds and marked privileges have been withdrawn.
-- Binding records and financial records remain available for independent audit.
BEGIN;
SET LOCAL search_path=pg_catalog;
LOCK TABLE p6one_finance_period.demo_durable_period_bindings IN SHARE MODE;
LOCK TABLE public.platform_access_grants IN SHARE MODE;

DO $contract$
BEGIN
 IF EXISTS (SELECT FROM p6one_finance_period.demo_durable_period_bindings WHERE revoked_at IS NULL)
   OR EXISTS (SELECT FROM public.platform_access_grants g
     WHERE g.module_key='finance' AND g.effect='allow' AND g.status='active'
       AND g.suspended_at IS NULL AND g.archived_at IS NULL
       AND g.starts_at<=clock_timestamp() AND (g.ends_at IS NULL OR g.ends_at>clock_timestamp())
       AND starts_with(g.justification,'Durable DEMO Finance recipe ')) THEN
   RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_REVOKE_BEFORE_ROLLBACK' USING ERRCODE='55000';
 END IF;
END
$contract$;

DROP POLICY p6one_durable_period_raw_read_guard ON public.project_financial_periods;
REVOKE EXECUTE ON FUNCTION p6one_finance_period.demo_durable_period_raw_read_allowed(uuid),
  p6one_finance_period.demo_durable_period_projection(uuid,uuid,date,text),
  public.p6one_demo_durable_period(uuid,uuid,date,text) FROM authenticated;

DO $patch$
DECLARE item record; target regprocedure; original text;
BEGIN
 FOR item IN SELECT * FROM (VALUES
  ('p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)',$before$  IF p6one_finance_period.scope_allowed(p_organization_id,required_scope,action_key) IS NOT TRUE
     OR (p6one_finance_period.demo_durable_period_actor(p_organization_id)
       AND NOT p6one_finance_period.demo_durable_period_allowed(
         p_organization_id,p_project_id,p_period_start,required_scope,action_key)) THEN$before$,$after$  IF p6one_finance_period.scope_allowed(p_organization_id,required_scope,action_key) IS NOT TRUE THEN$after$),
  ('p6one_finance_period.command(uuid,uuid,text,date,jsonb,uuid,timestamptz)',$before$ action_key := CASE p_operation WHEN 'create' THEN 'create' ELSE 'edit' END;
 IF p6one_finance_period.demo_durable_period_actor(p_organization_id)
    AND NOT p6one_finance_period.demo_durable_period_allowed(
      p_organization_id,p_project_id,p_period_start,NULL,action_key) THEN
   RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_SCOPE_DENIED' USING ERRCODE='42501';
 END IF;
 IF changed='{}' THEN RETURN jsonb_build_object('id',current_row.id,'updatedAt',current_row.updated_at); END IF;$before$,$after$ IF changed='{}' THEN RETURN jsonb_build_object('id',current_row.id,'updatedAt',current_row.updated_at); END IF;
 action_key := CASE p_operation WHEN 'create' THEN 'create' ELSE 'edit' END;$after$),
  ('p6one_finance_period.demo_recipe_period_command(uuid,uuid,text,date,jsonb,uuid,timestamptz)',$before$ IF p6one_finance_period.demo_durable_period_actor(p_organization_id) THEN
    PERFORM p6one_session_read.require_active(true);
    IF NOT p6one_finance_period.demo_durable_period_allowed(
       p_organization_id,p_project_id,p_period_start,NULL,
       CASE p_operation WHEN 'create' THEN 'create' WHEN 'update' THEN 'edit' END) THEN
       RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_SCOPE_DENIED' USING ERRCODE='42501';
    END IF;
 ELSIF p6one_finance_period.demo_recipe_grant_state(p_organization_id) IS DISTINCT FROM 'none' THEN$before$,$after$ IF p6one_finance_period.demo_recipe_grant_state(p_organization_id) IS DISTINCT FROM 'none' THEN$after$),
  ('p6one_finance_period.demo_recipe_grant_state(uuid)',$before$ IF v_actor IS NULL OR p_tenant IS NULL THEN RETURN 'none'; END IF;
 -- Older consumers cannot treat a durable bounded grant as an ordinary grant.
 IF p6one_finance_period.demo_durable_period_actor(p_tenant) THEN RETURN 'inconsistent'; END IF;$before$,$after$ IF v_actor IS NULL OR p_tenant IS NULL THEN RETURN 'none'; END IF;$after$)
 ) AS patches(signature,anchor,replacement)
 LOOP
   target:=to_regprocedure(item.signature);
   IF target IS NULL THEN RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_CONTRACT_MISSING: %',item.signature; END IF;
   original:=pg_get_functiondef(target);
   IF (length(original)-length(replace(original,item.anchor,'')))<>length(item.anchor) THEN
     RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_CONTRACT_CHANGED: %',item.signature;
   END IF;
   EXECUTE replace(original,item.anchor,item.replacement);
 END LOOP;
END
$patch$;

DO $contract$
BEGIN
 IF p6one_finance_period.demo_recipe_period_route_guarded() IS NOT TRUE
   OR p6one_finance_period.demo_recipe_period_table_guarded() IS NOT TRUE THEN
   RAISE EXCEPTION 'FINANCE_DURABLE_PERIOD_GUARD_REGRESSION' USING ERRCODE='55000';
 END IF;
END
$contract$;
COMMIT;
