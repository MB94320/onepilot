BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN
  RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED';
 END IF;
END $$;

-- The exposed object is a JOIN VIEW, not a table. RLS belongs on its source.
ALTER VIEW public.hr_employee_audit_history SET (security_invoker=true,security_barrier=true);
ALTER VIEW public.hr_employee_overview SET (security_invoker=true,security_barrier=true);
REVOKE ALL ON TABLE public.hr_employee_overview FROM PUBLIC,anon;
GRANT SELECT ON TABLE public.hr_employee_overview TO authenticated;
ALTER TABLE public.hr_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_audit_logs FORCE ROW LEVEL SECURITY;
DO $$ DECLARE item record; BEGIN
 FOR item IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='hr_audit_logs' LOOP
  EXECUTE format('DROP POLICY %I ON public.hr_audit_logs',item.policyname);
 END LOOP;
END $$;
CREATE POLICY hr_audit_canonical_read ON public.hr_audit_logs FOR SELECT TO authenticated
 USING (public.p6one_authorize(organization_id,'resources','READ'));
REVOKE ALL ON TABLE public.hr_audit_logs,public.hr_employee_audit_history FROM PUBLIC,anon,authenticated;
GRANT SELECT ON TABLE public.hr_audit_logs,public.hr_employee_audit_history TO authenticated;

CREATE FUNCTION public.p6one_hr_audit_immutable() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$ BEGIN
 RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_AUDIT_IMMUTABLE';
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_immutable() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER hr_audit_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON public.hr_audit_logs
FOR EACH STATEMENT EXECUTE FUNCTION public.p6one_hr_audit_immutable();

-- Same RPC identities, signatures and transactional engines. No role-based
-- substitute for the canonical decision, including the canonical Founder rule.
DO $port$ DECLARE item record; original text; patched text; BEGIN
 FOR item IN SELECT p.oid,p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN ('create_hr_employee_with_contract','update_hr_employee_with_contract','set_hr_employee_archived') LOOP
  original:=pg_get_functiondef(item.oid);
  patched:=regexp_replace(original,
   $pattern$(?is)public\.has_organization_role\(\s*(target_organization_id|current_employee\.organization_id)\s*,\s*array\[[^]]*\]\s*\)$pattern$,
   $replacement$public.p6one_authorize(\1, 'resources', 'WRITE')$replacement$,'g');
  IF patched=original OR patched~*'public\.has_organization_role' THEN RAISE EXCEPTION 'RH_RPC_SOURCE_CONTRACT_CHANGED'; END IF;
  EXECUTE patched;
  EXECUTE format('ALTER FUNCTION %s SET search_path=pg_catalog,public,extensions',item.signature);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon',item.signature);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',item.signature);
 END LOOP;
END $port$;

-- Preserve existing permissive row scopes, but never permit a direct table
-- write when the same canonical permission denies the RPC.
DO $$ DECLARE object_name text; BEGIN
 FOREACH object_name IN ARRAY ARRAY['hr_employees','hr_employee_contracts','hr_employee_skills'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',object_name);
  EXECUTE format('CREATE POLICY rh_canonical_read_boundary ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (public.p6one_authorize(organization_id,''resources'',''READ''))',object_name);
  EXECUTE format('CREATE POLICY rh_canonical_insert_boundary ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.p6one_authorize(organization_id,''resources'',''WRITE''))',object_name);
  EXECUTE format('CREATE POLICY rh_canonical_update_boundary ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.p6one_authorize(organization_id,''resources'',''WRITE'')) WITH CHECK (public.p6one_authorize(organization_id,''resources'',''WRITE''))',object_name);
  EXECUTE format('CREATE POLICY rh_canonical_delete_boundary ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (public.p6one_authorize(organization_id,''resources'',''WRITE''))',object_name);
 END LOOP;
END $$;
-- Trigger-only audited writes. SECURITY DEFINER is required because the client
-- has no INSERT right on the audit ledger; no arbitrary actor supplied by UI.
ALTER FUNCTION public.audit_hr_employee_changes() SET search_path=pg_catalog,public;
ALTER FUNCTION public.audit_hr_contract_changes() SET search_path=pg_catalog,public;
REVOKE ALL ON FUNCTION public.audit_hr_employee_changes(),public.audit_hr_contract_changes() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
