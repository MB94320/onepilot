-- Stop accepting new weighting configurations. Existing audit snapshots and scores stay frozen.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout='5s';
DO $guard$
DECLARE
 definition text := pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure);
 anchor constant text := 'NEW.template_snapshot:=p6one_delivery.prepare_hr_audit_snapshot(NEW.organization_id);';
 weighted constant text := $replacement$NEW.template_snapshot:=p6one_delivery.hr_audit_weighting(
   p6one_delivery.prepare_hr_audit_snapshot(NEW.organization_id),NEW.organization_id,NEW.id,
   coalesce(NEW.template_snapshot->'weightOverridesInput','{}'::jsonb),TG_OP);$replacement$;
BEGIN
 IF cardinality(string_to_array(definition,weighted))<>2
   OR position('AUDIT_TEMPLATE_IMMUTABLE' IN definition)=0 THEN
  RAISE EXCEPTION 'HR_AUDIT_WEIGHTS_GUARD_PRECONDITION';
 END IF;
 EXECUTE replace(definition,weighted,anchor);
END
$guard$;

CREATE OR REPLACE FUNCTION public.p6one_hr_audit_create(
  p_tenant uuid, p_audit uuid, p_title text, p_date date, p_scope text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $function$
DECLARE
  prior public.project_audits;
  title text := btrim(p_title);
  scope text := nullif(btrim(p_scope), '');
BEGIN
  PERFORM p6one_delivery.require_hr_audit_access(p_tenant, true);
  IF p_audit IS NULL OR title IS NULL OR length(title) NOT BETWEEN 1 AND 240
    OR p_date IS NULL OR NOT isfinite(p_date) OR length(scope) > 12000 THEN
    RAISE EXCEPTION 'HR_AUDIT_INVALID_DRAFT' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('hr-audit-draft:' || p_audit::text, 0));
  SELECT * INTO prior FROM public.project_audits a
  WHERE a.organization_id = p_tenant AND a.id = p_audit AND a.project_id IS NULL
    AND a.template_id = 'P6ONE_HR_AUDIT' AND a.archived_at IS NULL;
  IF FOUND THEN
    IF (prior.audit_title, prior.audit_date, prior.audit_scope) IS DISTINCT FROM (title, p_date, scope) THEN
      RAISE EXCEPTION 'HR_AUDIT_DRAFT_CONFLICT' USING ERRCODE = '23505';
    END IF;
  ELSE
    INSERT INTO public.project_audits (
      id, organization_id, audit_number, audit_type, audit_date, audit_title, audit_scope,
      status, workflow_stage, template_id, template_version
    ) VALUES (
      p_audit, p_tenant, p6one_delivery.next_number(p_tenant,'audit'), 'internal', p_date, title, scope,
      'planned', 'planned', 'P6ONE_HR_AUDIT', 1
    );
  END IF;
  RETURN public.p6one_hr_audit_read(p_tenant, p_audit);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_create(uuid,uuid,text,date,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_create(uuid,uuid,text,date,text) TO authenticated;

DROP FUNCTION public.p6one_hr_audit_create_with_weights(uuid,uuid,text,date,text,jsonb);
DROP FUNCTION p6one_delivery.hr_audit_weighting(jsonb,uuid,uuid,jsonb,text);
NOTIFY pgrst,'reload schema';
COMMIT;
