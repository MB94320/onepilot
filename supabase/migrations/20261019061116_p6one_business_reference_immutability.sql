-- Assigned business identities only. No allocator, historical row, ACL or RLS change.
-- INVOKER: this guard adds no authority and never reads another business record.
BEGIN;
CREATE FUNCTION p6one_delivery.business_reference_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $guard$
BEGIN
 IF (to_jsonb(NEW)->>TG_ARGV[0]) IS DISTINCT FROM (to_jsonb(OLD)->>TG_ARGV[0]) THEN
  RAISE EXCEPTION USING
   ERRCODE = '23514',
   MESSAGE = 'La référence d’un objet existant est immuable.',
   DETAIL = 'BUSINESS_REFERENCE_IMMUTABLE';
 END IF;
 RETURN NEW;
END;
$guard$;

-- BEFORE UPDATE (not only UPDATE OF code) also protects against other triggers
-- assigning an identity while an unrelated column is being edited.
-- Alphabetically last BEFORE guard runs after current scope/workflow triggers.
DO $install$
DECLARE relation_name text; reference_column text;
BEGIN
 FOREACH relation_name IN ARRAY ARRAY[
  'project_projects','project_tasks','project_work_packages','project_milestones',
  'project_actions','project_risks','project_nonconformities','project_deliverables','project_audits'
 ] LOOP
  reference_column := CASE WHEN relation_name='project_audits' THEN 'audit_number' ELSE 'code' END;
  EXECUTE format(
   'CREATE TRIGGER zz_p6_business_reference_immutable BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION p6one_delivery.business_reference_immutable(%L)',
   relation_name, reference_column
  );
 END LOOP;
END;
$install$;
COMMIT;
