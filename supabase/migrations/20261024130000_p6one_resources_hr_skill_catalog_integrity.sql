BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;

-- The existing catalogue is the master. hr_skills is its existing Project FK
-- compatibility projection, with the SAME id; it is never independently edited.
CREATE OR REPLACE FUNCTION public.p6one_hr_skill_catalog_integrity() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE pair record; definitions jsonb;
BEGIN
 IF TG_TABLE_NAME<>'hr_skill_catalog' OR TG_WHEN<>'BEFORE' THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_CONTEXT_INVALID'; END IF;
 IF auth.uid() IS NULL THEN
  IF current_user<>'postgres' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_CATALOG_DENIED'; END IF;
 ELSIF NOT public.p6one_authorize(CASE WHEN TG_OP='DELETE' THEN OLD.organization_id ELSE NEW.organization_id END,'resources','WRITE') THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_CATALOG_DENIED';
 END IF;
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_USE_INACTIVE_STATUS'; END IF;
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id OR NEW.code IS DISTINCT FROM OLD.code) THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_IDENTITY_IMMUTABLE'; END IF;
 IF nullif(btrim(NEW.code),'') IS NULL OR length(NEW.code)>100 OR nullif(btrim(NEW.name),'') IS NULL OR length(NEW.name)>300 THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_FIELDS_INVALID'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('rh-skill-code:'||NEW.organization_id::text||':'||lower(btrim(NEW.code)),0));
 IF EXISTS(SELECT 1 FROM public.hr_skill_catalog s WHERE s.organization_id=NEW.organization_id AND lower(btrim(s.code))=lower(btrim(NEW.code)) AND s.id<>NEW.id) THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='RH_SKILL_CATALOG_CODE_CONFLICT'; END IF;
 IF EXISTS(SELECT 1 FROM public.hr_skills s WHERE s.organization_id=NEW.organization_id AND lower(btrim(s.code))=lower(btrim(NEW.code)) AND s.id<>NEW.id) THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='RH_SKILL_COMPAT_ID_CONFLICT'; END IF;
 IF (NEW.chapter_code IS NULL)<>(NEW.subchapter_code IS NULL) THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_CLASSIFICATION_INVALID'; END IF;
 IF NEW.chapter_code IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_skill_catalog s WHERE s.organization_id=NEW.organization_id AND s.chapter_code=NEW.chapter_code AND s.subchapter_code=NEW.subchapter_code AND s.family IS NOT DISTINCT FROM NEW.family AND s.category IS NOT DISTINCT FROM NEW.category AND (s.id<>NEW.id OR TG_OP='UPDATE')) THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_CLASSIFICATION_INVALID'; END IF;
 FOREACH definitions IN ARRAY ARRAY[NEW.level_expectations,NEW.level_evidence] LOOP
  IF definitions IS NULL OR jsonb_typeof(definitions)<>'object' THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_LEVELS_INVALID'; END IF;
  FOR pair IN SELECT key,value FROM jsonb_each(definitions) LOOP
   IF pair.key<>ALL(ARRAY['0','1','2','3','4']) OR jsonb_typeof(pair.value)<>'string' OR length(pair.value#>>'{}')>4000 THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_LEVELS_INVALID'; END IF;
  END LOOP;
 END LOOP;
 IF TG_OP='INSERT' THEN NEW.created_by:=auth.uid(); IF auth.uid() IS NOT NULL THEN NEW.source_version:='P6ONE_CUSTOM_V1'; END IF;
 ELSE NEW.created_by:=OLD.created_by;NEW.created_at:=OLD.created_at;NEW.source_version:=OLD.source_version; END IF;
 NEW.updated_by:=auth.uid();NEW.updated_at:=clock_timestamp();
 -- Disable without destroying evaluations, history or Project references.
 IF NEW.is_active THEN NEW.archived_at:=NULL; ELSIF TG_OP='INSERT' THEN NEW.archived_at:=clock_timestamp(); ELSE NEW.archived_at:=coalesce(OLD.archived_at,clock_timestamp()); END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_skill_catalog_integrity() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.p6one_hr_skill_compat_integrity() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_TABLE_NAME<>'hr_skills' OR TG_WHEN<>'BEFORE' OR TG_OP='DELETE' THEN RAISE EXCEPTION 'RH_SKILL_USE_CANONICAL_CATALOG'; END IF;
 -- Only the tightly scoped catalogue AFTER trigger or a trusted seed may write
 -- the compatibility row. A client cannot manufacture trigger depth/DB owner.
 IF current_user<>'postgres' OR (pg_trigger_depth()<2 AND auth.uid() IS NOT NULL) OR NOT EXISTS(
  SELECT 1 FROM public.hr_skill_catalog s WHERE s.id=NEW.id AND s.organization_id=NEW.organization_id AND s.code=NEW.code AND s.name=NEW.name AND s.description IS NOT DISTINCT FROM NEW.description AND s.is_active=NEW.is_active
 ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_SKILL_USE_CANONICAL_CATALOG'; END IF;
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organization_id<>OLD.organization_id) THEN RAISE EXCEPTION 'RH_SKILL_COMPAT_IDENTITY_IMMUTABLE'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.p6one_hr_skill_compat_integrity() FROM PUBLIC,anon,authenticated;

-- Definer is limited to compatibility projection + the existing immutable audit
-- ledger (clients cannot insert audit rows). No authorization/identity mutation.
CREATE OR REPLACE FUNCTION public.p6one_hr_skill_catalog_audit_compat() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE event text;
BEGIN
 IF TG_TABLE_NAME<>'hr_skill_catalog' OR TG_WHEN<>'AFTER' OR TG_OP<>ALL(ARRAY['INSERT','UPDATE']) THEN RAISE EXCEPTION 'RH_SKILL_CATALOG_CONTEXT_INVALID'; END IF;
 IF EXISTS(SELECT 1 FROM public.hr_skills WHERE id=NEW.id AND organization_id<>NEW.organization_id) THEN RAISE EXCEPTION 'RH_SKILL_COMPAT_ID_CONFLICT'; END IF;
 INSERT INTO public.hr_skills(id,organization_id,code,name,description,is_active,created_at,updated_at)
 VALUES(NEW.id,NEW.organization_id,NEW.code,NEW.name,NEW.description,NEW.is_active,NEW.created_at,NEW.updated_at)
 ON CONFLICT(id) DO UPDATE SET code=EXCLUDED.code,name=EXCLUDED.name,description=EXCLUDED.description,is_active=EXCLUDED.is_active,updated_at=EXCLUDED.updated_at;
 event:=CASE WHEN TG_OP='INSERT' THEN 'created' WHEN NEW.is_active=false AND OLD.is_active=true THEN 'archived' WHEN NEW.is_active=true AND OLD.is_active=false THEN 'reactivated' ELSE 'updated' END;
 INSERT INTO public.hr_audit_logs(organization_id,employee_id,entity_type,entity_id,action,old_values,new_values,performed_by,performed_at,metadata)
 VALUES(NEW.organization_id,NULL,'hr_reference',NEW.id,event,CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) END,to_jsonb(NEW),auth.uid(),clock_timestamp(),jsonb_build_object('source','canonical_hr_reference','table','hr_skill_catalog'));
 RETURN NULL;
END $$;
ALTER FUNCTION public.p6one_hr_skill_catalog_audit_compat() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.p6one_hr_skill_catalog_audit_compat() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rh_skill_catalog_integrity ON public.hr_skill_catalog;
CREATE TRIGGER rh_skill_catalog_integrity BEFORE INSERT OR UPDATE OR DELETE ON public.hr_skill_catalog FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_skill_catalog_integrity();
DROP TRIGGER IF EXISTS rh_skill_compat_integrity ON public.hr_skills;
CREATE TRIGGER rh_skill_compat_integrity BEFORE INSERT OR UPDATE OR DELETE ON public.hr_skills FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_skill_compat_integrity();
DROP TRIGGER IF EXISTS rh_skill_catalog_audit_compat ON public.hr_skill_catalog;
CREATE TRIGGER rh_skill_catalog_audit_compat AFTER INSERT OR UPDATE ON public.hr_skill_catalog FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_skill_catalog_audit_compat();
NOTIFY pgrst,'reload schema';
COMMIT;
