-- Configure a single future audit before the existing QMS snapshot is sealed.
BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL lock_timeout='5s';

CREATE FUNCTION p6one_delivery.hr_audit_weighting(
 p_snapshot jsonb,p_tenant uuid,p_audit uuid,p_weights jsonb,p_operation text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $function$
DECLARE
 weighted jsonb;
BEGIN
 IF jsonb_typeof(p_weights) IS DISTINCT FROM 'object' OR octet_length(p_weights::text)>16384 THEN
  RAISE EXCEPTION 'HR_AUDIT_WEIGHTS_INVALID' USING ERRCODE='22023';
 END IF;
 IF p_weights='{}'::jsonb THEN RETURN p_snapshot; END IF;
 IF p_operation IS DISTINCT FROM 'INSERT' THEN
  RAISE EXCEPTION 'HR_AUDIT_WEIGHTS_INSERT_ONLY' USING ERRCODE='42501';
 END IF;
 PERFORM p6one_delivery.require_hr_audit_access(p_tenant,true);
 IF p_audit IS NULL OR EXISTS (
  SELECT FROM jsonb_each(p_weights) w WHERE w.value NOT IN ('1'::jsonb,'2'::jsonb,'3'::jsonb)
   OR NOT EXISTS (SELECT FROM jsonb_array_elements(p_snapshot->'questions') q WHERE q->>'code'=w.key)
 ) THEN RAISE EXCEPTION 'HR_AUDIT_WEIGHTS_INVALID' USING ERRCODE='22023'; END IF;

 SELECT jsonb_agg(CASE WHEN p_weights ? (q.value->>'code')
   THEN jsonb_set(q.value,'{weight}',p_weights->(q.value->>'code')) ELSE q.value END ORDER BY q.ord)
 INTO weighted FROM jsonb_array_elements(p_snapshot->'questions') WITH ORDINALITY AS q(value,ord);
 RETURN p_snapshot || jsonb_build_object('questions',weighted,'weighting',jsonb_build_object(
   'id',p_audit,'revision',1,'referenceVersion',p_snapshot->'version','overrides',p_weights,
   'configuredBy',auth.uid(),'configuredAt',statement_timestamp()));
END
$function$;
REVOKE ALL ON FUNCTION p6one_delivery.hr_audit_weighting(jsonb,uuid,uuid,jsonb,text)
 FROM PUBLIC,anon,authenticated,service_role;

DO $guard$
DECLARE
 definition text := pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure);
 anchor constant text := 'NEW.template_snapshot:=p6one_delivery.prepare_hr_audit_snapshot(NEW.organization_id);';
 weighted constant text := $replacement$NEW.template_snapshot:=p6one_delivery.hr_audit_weighting(
   p6one_delivery.prepare_hr_audit_snapshot(NEW.organization_id),NEW.organization_id,NEW.id,
   coalesce(NEW.template_snapshot->'weightOverridesInput','{}'::jsonb),TG_OP);$replacement$;
BEGIN
 IF cardinality(string_to_array(definition,anchor))<>2
   OR position('AUDIT_TEMPLATE_IMMUTABLE' IN definition)=0 THEN
  RAISE EXCEPTION 'HR_AUDIT_WEIGHTS_GUARD_PRECONDITION';
 END IF;
 EXECUTE replace(definition,anchor,weighted);
END
$guard$;

CREATE FUNCTION public.p6one_hr_audit_create_with_weights(
 p_tenant uuid,p_audit uuid,p_title text,p_date date,p_scope text,p_weights jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $function$
DECLARE
 prior public.project_audits;
 title text := btrim(p_title);
 scope text := nullif(btrim(p_scope),'');
BEGIN
 PERFORM p6one_delivery.require_hr_audit_access(p_tenant,true);
 IF p_audit IS NULL OR title IS NULL OR length(title) NOT BETWEEN 1 AND 240
   OR p_date IS NULL OR NOT isfinite(p_date) OR length(scope)>12000
   OR jsonb_typeof(p_weights) IS DISTINCT FROM 'object' OR octet_length(p_weights::text)>16384
 THEN RAISE EXCEPTION 'HR_AUDIT_INVALID_DRAFT' USING ERRCODE='22023'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('hr-audit-draft:'||p_audit::text,0));
 SELECT * INTO prior FROM public.project_audits a WHERE a.organization_id=p_tenant
   AND a.id=p_audit AND a.project_id IS NULL AND a.template_id='P6ONE_HR_AUDIT' AND a.archived_at IS NULL;
 IF FOUND THEN
  IF (prior.audit_title,prior.audit_date,prior.audit_scope,coalesce(prior.template_snapshot#>'{weighting,overrides}','{}'::jsonb))
     IS DISTINCT FROM (title,p_date,scope,p_weights)
  THEN RAISE EXCEPTION 'HR_AUDIT_DRAFT_CONFLICT' USING ERRCODE='23505'; END IF;
 ELSE
  INSERT INTO public.project_audits (
   id,organization_id,audit_number,audit_type,audit_date,audit_title,audit_scope,status,
   workflow_stage,template_id,template_version,template_snapshot
  ) VALUES (p_audit,p_tenant,p6one_delivery.next_number(p_tenant,'audit'),'internal',p_date,title,scope,
   'planned','planned','P6ONE_HR_AUDIT',1,jsonb_build_object('weightOverridesInput',p_weights));
 END IF;
 RETURN public.p6one_hr_audit_read(p_tenant,p_audit);
END
$function$;
REVOKE ALL ON FUNCTION public.p6one_hr_audit_create_with_weights(uuid,uuid,text,date,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p6one_hr_audit_create_with_weights(uuid,uuid,text,date,text,jsonb)
 TO authenticated;

CREATE OR REPLACE FUNCTION public.p6one_hr_audit_create(p_tenant uuid,p_audit uuid,p_title text,p_date date,p_scope text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $function$
 SELECT public.p6one_hr_audit_create_with_weights(p_tenant,p_audit,p_title,p_date,p_scope,'{}'::jsonb)
$function$;

NOTIFY pgrst,'reload schema';
COMMIT;
