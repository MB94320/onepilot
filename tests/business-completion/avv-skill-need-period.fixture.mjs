import {readFileSync} from 'node:fs';
const file=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const source=file('supabase/migrations/20261012141807_p6one_avv_canonical_continuity.sql');
const candidate=name=>file('docs/p6one-v18/candidates/avv-skill-need-period'+name+'.sql');
const body=(schema,name)=>{const start=source.indexOf('CREATE FUNCTION '+schema+'.'+name+'(');if(start<0)throw Error(name);return source.slice(start).split('$$').slice(0,2).join('$$')+'$$;';};
const id=n=>'74000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [tenant,other,opportunity,skill,actor,project]=Array.from({length:6},(_,n)=>id(n+1));
const fixture=`
DO $fixture_guard$ BEGIN IF current_database()<>'p6one_avv_skill_period_fixture' THEN RAISE EXCEPTION 'WRONG_FIXTURE_DATABASE'; END IF; END $fixture_guard$;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_delivery;
CREATE ROLE anon;
CREATE ROLE authenticated;
GRANT USAGE ON SCHEMA p6one_delivery,auth TO authenticated;
SET check_function_bodies=on;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT '${actor}'::uuid$$;
CREATE TABLE public.commercial_opportunities(id uuid PRIMARY KEY,organization_id uuid,code text,title text);
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid,opportunity_id uuid,source_type text);
CREATE TABLE public.hr_skill_catalog(id uuid PRIMARY KEY,organization_id uuid,code text,name text,family text,is_active boolean,archived_at timestamptz);
CREATE TABLE public.project_skill_requirements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,source_opportunity_id uuid,
 project_id uuid,avv_revision int DEFAULT 1, skill_id uuid,skill_code text,skill_name text,skill_family text,required_level int,minimum_people int,
 planned_hours numeric,justification text, created_at timestamptz DEFAULT statement_timestamp(),updated_at timestamptz);
CREATE TABLE p6one_delivery.gate_templates(id uuid,kind text);
CREATE TABLE p6one_delivery.gate_reviews(organization_id uuid,target_type text,target_id uuid,template_id uuid,decision text);
CREATE TABLE p6one_delivery.commands(organization_id uuid,actor_id uuid,request_id uuid,operation text,payload jsonb,result jsonb);
CREATE TABLE public.canonical_audit_events(actor_user_id uuid,organization_id uuid,action_key text,target_type text,target_id uuid,result text,metadata jsonb);
CREATE TABLE p6one_delivery.business_requirements(id uuid,organization_id uuid,opportunity_id uuid,project_id uuid,code text);
CREATE TABLE public.project_risks(id uuid,organization_id uuid,source_opportunity_id uuid,project_id uuid,avv_revision int,code text,
 title text,description text,probability int,impact int,mitigation_plan text,review_date date);
CREATE FUNCTION p6one_delivery.target_guard(p_tenant uuid, p_kind text, p_id uuid,p_action text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF p_tenant<>'${tenant}' OR nullif(current_setting('avv_fixture.aal',true),'') IS DISTINCT FROM 'aal2'
    OR (p_action='WRITE' AND current_setting('avv_fixture.authority',true)<>'write') THEN RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
 IF NOT ((p_kind='opportunity' AND p_id='${opportunity}') OR (p_kind='project' AND p_id='${project}')) THEN
  RAISE EXCEPTION 'SCOPE_DENIED' USING ERRCODE='42501'; END IF;
END$$;
CREATE FUNCTION p6one_delivery.lock_target(uuid,text,uuid) RETURNS void LANGUAGE sql AS $$SELECT pg_advisory_xact_lock(hashtextextended($1::text||$2||$3::text,0))$$;
INSERT INTO public.commercial_opportunities VALUES ('${opportunity}','${tenant}','OPP-QA','Fixture AVV');
INSERT INTO public.project_projects VALUES ('${project}','${tenant}','${opportunity}','opportunity');
INSERT INTO public.hr_skill_catalog VALUES ('${skill}','${tenant}','SKL-QA','Synthetic skill','QA',true,NULL);
${body('p6one_delivery','avv_parent_integrity')}
CREATE TRIGGER project_skill_requirements_avv_parent BEFORE INSERT OR UPDATE ON public.project_skill_requirements
FOR EACH ROW EXECUTE FUNCTION p6one_delivery.avv_parent_integrity();
${body('p6one_delivery','avv_command')}
${body('p6one_delivery','avv_detail')}
${body('p6one_delivery','attach_avv_objects')}
${body('public','p6_avv_detail')}
${body('public','p6_avv_command')}
REVOKE ALL ON FUNCTION p6one_delivery.avv_command(uuid,text,uuid,uuid,jsonb,text),p6one_delivery.avv_detail(uuid,uuid),
 p6one_delivery.attach_avv_objects(uuid,uuid,uuid),public.p6_avv_command(uuid,text,uuid,uuid,jsonb,text),public.p6_avv_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION p6one_delivery.avv_command(uuid,text,uuid,uuid,jsonb,text),p6one_delivery.avv_detail(uuid,uuid),
 p6one_delivery.attach_avv_objects(uuid,uuid,uuid),public.p6_avv_command(uuid,text,uuid,uuid,jsonb,text),public.p6_avv_detail(uuid,uuid) TO authenticated;
ALTER TABLE public.project_skill_requirements ENABLE ROW LEVEL SECURITY;
CREATE POLICY project_skill_requirements_avv_direct_deny ON public.project_skill_requirements AS RESTRICTIVE FOR ALL TO anon,authenticated
 USING(project_id IS NOT NULL) WITH CHECK(project_id IS NOT NULL);
GRANT SELECT,UPDATE ON public.project_skill_requirements TO authenticated;
INSERT INTO public.project_skill_requirements (id,organization_id,source_opportunity_id,skill_id,skill_name,required_level,minimum_people,planned_hours)
 VALUES ('${id(10)}','${tenant}','${opportunity}','${skill}','Synthetic skill',2,1,16);
`;
const commands=`
SET ROLE authenticated;
SELECT set_config('avv_fixture.aal','aal2',false),set_config('avv_fixture.authority','write',false);
DO $checks$
DECLARE history uuid:='${id(10)}'; new_id uuid; detail jsonb; edited jsonb; with_dates jsonb;
 common jsonb:='{"skillId":"${skill}","requiredLevel":2,"minimumPeople":1,"plannedHours":16}';
 dates jsonb:='{"plannedStartDate":"2028-02-29","plannedEndDate":"2028-03-01"}';
BEGIN
 detail:=public.p6_avv_detail('${tenant}','${opportunity}');
 IF NOT (detail @> '{"needPeriodV1":true,"needs":[{"id":"${id(10)}","planned_start_date":null,"planned_end_date":null}]}') THEN RAISE EXCEPTION 'LEGACY_PERIOD_CHANGED'; END IF;
 new_id:=(public.p6_avv_command('${tenant}','SAVE_AVV_SKILL_NEED','${id(20)}','${opportunity}',common||dates,'Fixture') ->> 'id')::uuid;
 with_dates:=public.p6_avv_detail('${tenant}','${opportunity}')->'needs';
 IF NOT EXISTS(SELECT FROM jsonb_array_elements(with_dates) n WHERE n @> jsonb_build_object('id',new_id,'planned_start_date','2028-02-29','planned_end_date','2028-03-01')) THEN RAISE EXCEPTION 'PERIOD_NOT_PERSISTED'; END IF;
 IF (public.p6_avv_command('${tenant}','SAVE_AVV_SKILL_NEED','${id(20)}','${opportunity}',common||dates,'Fixture')->>'id')::uuid IS DISTINCT FROM new_id THEN RAISE EXCEPTION 'REPLAY'; END IF;
 edited:=common||jsonb_build_object('id',new_id,'revision',1,'plannedHours',24);
 PERFORM public.p6_avv_command('${tenant}','SAVE_AVV_SKILL_NEED','${id(21)}','${opportunity}',edited,'Legacy client');
 IF NOT EXISTS(SELECT FROM jsonb_array_elements(public.p6_avv_detail('${tenant}','${opportunity}')->'needs') n
    WHERE n @> jsonb_build_object('id',new_id,'planned_start_date','2028-02-29','planned_end_date','2028-03-01','planned_hours',24)) THEN RAISE EXCEPTION 'LEGACY_EDIT_DROPPED_PERIOD'; END IF;
 BEGIN PERFORM public.p6_avv_command('${tenant}','SAVE_AVV_SKILL_NEED','${id(22)}','${opportunity}',edited||dates,'Stale');
  RAISE EXCEPTION 'EXPECTED_STALE'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AVV_STALE_REVISION' THEN RAISE; END IF; END;
 FOR edited IN SELECT value FROM jsonb_array_elements('[{"plannedStartDate":"2028-02-29"},{"plannedStartDate":"2026-02-29","plannedEndDate":"2026-03-01"},{"plannedStartDate":"2026-03-01","plannedEndDate":"2026-02-28"}]') LOOP
  BEGIN PERFORM public.p6_avv_command('${tenant}','SAVE_AVV_SKILL_NEED','${id(23)}','${opportunity}',common||edited,'Invalid dates');
   RAISE EXCEPTION 'EXPECTED_VALIDATION'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'VALIDATION_ERROR' THEN RAISE; END IF; END;
 END LOOP;
 PERFORM public.p6_avv_command('${tenant}','SAVE_AVV_SKILL_NEED','${id(24)}','${opportunity}',common||dates||jsonb_build_object('id',history,'revision',1),'Date historical source');
 PERFORM public.p6_avv_command('${tenant}','SAVE_AVV_SKILL_NEED','${id(25)}','${opportunity}',common||'{"plannedStartDate":"","plannedEndDate":""}'::jsonb||jsonb_build_object('id',history,'revision',2),'Clear dates');
 PERFORM set_config('avv_fixture.aal','aal1',true);
 BEGIN PERFORM public.p6_avv_detail('${tenant}','${opportunity}'); RAISE EXCEPTION 'EXPECTED_AAL2'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('avv_fixture.aal','aal2',true);
 BEGIN PERFORM public.p6_avv_detail('${other}','${opportunity}'); RAISE EXCEPTION 'EXPECTED_TENANT'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$checks$;
RESET ROLE;
INSERT INTO p6one_delivery.gate_templates VALUES ('${id(30)}','AVV');
INSERT INTO p6one_delivery.gate_reviews VALUES ('${tenant}','opportunity','${opportunity}','${id(30)}','approved');
SET ROLE authenticated;
DO $review$
BEGIN
 IF (public.p6_avv_detail('${tenant}','${opportunity}')->>'canWrite')::boolean THEN RAISE EXCEPTION 'REVIEW_STILL_WRITABLE'; END IF;
 BEGIN PERFORM public.p6_avv_command('${tenant}','SAVE_AVV_SKILL_NEED','${id(31)}','${opportunity}','{}','Frozen');
  RAISE EXCEPTION 'EXPECTED_FROZEN'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'REVIEWED_AVV_IMMUTABLE' THEN RAISE; END IF; END;
 PERFORM p6one_delivery.attach_avv_objects('${tenant}','${opportunity}','${project}');
 IF NOT EXISTS(SELECT FROM jsonb_array_elements(public.p6_avv_detail('${tenant}','${opportunity}')->'needs') n
  WHERE n @> '{"project_id":"${project}","planned_start_date":"2028-02-29","planned_end_date":"2028-03-01"}') THEN RAISE EXCEPTION 'HANDOVER_PERIOD_LOST'; END IF;
 IF EXISTS(SELECT FROM public.project_skill_requirements) THEN RAISE EXCEPTION 'DIRECT_READ_OPENED'; END IF;
END$review$;
RESET ROLE;
DO $audit$ BEGIN IF NOT EXISTS (SELECT FROM public.canonical_audit_events WHERE action_key='SAVE_AVV_SKILL_NEED'
 AND metadata->'after'->>'planned_start_date'='2028-02-29') THEN RAISE EXCEPTION 'AUDIT_PERIOD_LOST'; END IF; END$audit$;
SELECT 'AVV_SKILL_NEED_PERIOD_PG17_PASS';
`;
const rollbackChecks=`
SET ROLE authenticated;
DO $rollback$ BEGIN
 IF public.p6_avv_detail('${tenant}','${opportunity}') ? 'needPeriodV1' THEN RAISE EXCEPTION 'ROLLBACK_CONTRACT'; END IF;
END$rollback$;
RESET ROLE;
DO $rollback_rows$ BEGIN
 IF (SELECT count(*) FROM public.project_skill_requirements WHERE planned_start_date='2028-02-29' AND planned_end_date='2028-03-01')<>1
 OR (SELECT count(*) FROM public.canonical_audit_events WHERE action_key='SAVE_AVV_SKILL_NEED')<>4
 THEN RAISE EXCEPTION 'ROLLBACK_DATA_LOSS'; END IF;
END$rollback_rows$;
SELECT 'AVV_SKILL_NEED_PERIOD_ROLLBACK_PG17_PASS';
`;
process.stdout.write(fixture+candidate('')+commands+candidate('-rollback')+rollbackChecks+candidate(''));
