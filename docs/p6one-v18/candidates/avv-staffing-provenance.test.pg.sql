\set ON_ERROR_STOP on
DO $roles$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
END
$roles$;
CREATE SCHEMA auth;
CREATE SCHEMA p6one_delivery;
CREATE SCHEMA fixture;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT '10000000-0000-4000-8000-000000000001'::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))
$$;
CREATE FUNCTION public.p6one_authorize(p_tenant uuid,p_module text,p_action text,p_scope text DEFAULT 'tenant',p_object uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_tenant='20000000-0000-4000-8000-000000000001'::uuid AND p_action='READ'
  AND (p_module='commerce' OR (p_module='resources' AND current_setting('fixture.resources',true)='on'))
$$;
CREATE TABLE public.commercial_opportunities(id uuid PRIMARY KEY,organization_id uuid,code text,title text);
CREATE TABLE public.commercial_documents(id uuid PRIMARY KEY,organization_id uuid,opportunity_id uuid,document_type text,status text);
CREATE TABLE public.project_projects(id uuid PRIMARY KEY,organization_id uuid,opportunity_id uuid,source_type text,archived_at timestamptz);
CREATE TABLE public.project_skill_requirements(
 id uuid,organization_id uuid,source_opportunity_id uuid,project_id uuid,avv_revision integer,skill_id uuid,skill_name text,
 required_level integer,minimum_people integer,planned_hours numeric,planned_start_date date,planned_end_date date,
 justification text,created_at timestamptz
);
CREATE TABLE public.project_risks(
 id uuid,organization_id uuid,source_opportunity_id uuid,project_id uuid,avv_revision integer,code text,title text,
 description text,probability integer,impact integer,mitigation_plan text,review_date date
);
CREATE TABLE public.hr_skill_catalog(id uuid,organization_id uuid,name text,is_active boolean,archived_at timestamptz);
CREATE TABLE p6one_delivery.gate_reviews(organization_id uuid,target_type text,target_id uuid,decision text,template_id uuid);
CREATE TABLE p6one_delivery.gate_templates(id uuid,kind text);
CREATE TABLE p6one_delivery.business_requirements(organization_id uuid,opportunity_id uuid,code text);

CREATE FUNCTION p6one_delivery.target_guard(p_tenant uuid,p_type text,p_target uuid,p_action text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF p_type<>'opportunity' OR p_target<>'30000000-0000-4000-8000-000000000001'::uuid
  OR public.p6one_authorize(p_tenant,'commerce',p_action) IS NOT TRUE
 THEN RAISE EXCEPTION 'GRANT_DENIED' USING ERRCODE='42501'; END IF;
END
$$;
CREATE FUNCTION fixture.expect(p_check boolean) RETURNS void LANGUAGE plpgsql AS $$
 BEGIN IF p_check IS NOT TRUE THEN RAISE EXCEPTION 'AVV_ATTESTATION_FIXTURE_FAILED'; END IF; END
$$;
GRANT USAGE ON SCHEMA fixture,p6one_delivery TO authenticated;
ALTER TABLE public.commercial_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_projects ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.commercial_documents,public.project_projects TO authenticated;

INSERT INTO public.commercial_opportunities VALUES
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','AVV-001','Visible synthetic scope'),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','AVV-002','Other opportunity'),
 ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','AVV-001','Other organization');
INSERT INTO public.commercial_documents VALUES
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','order','CANCELLED'),
 ('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','order','PENDING'),
 ('40000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003','order','PENDING');
INSERT INTO public.project_projects VALUES
 ('50000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','opportunity',NULL),
 ('50000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003','opportunity',NULL);
INSERT INTO public.project_skill_requirements VALUES
 ('60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',NULL,1,NULL,'Skill',2,1,20,'2027-01-11','2027-01-15','',now());

CREATE FUNCTION p6one_delivery.avv_detail(p_tenant uuid,p_opportunity uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE model jsonb;can_write boolean:=false;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_opportunity,'READ');
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'opportunity',p_opportunity,'WRITE');can_write:=true;
 EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE='42501' OR SQLERRM IN ('ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED') THEN can_write:=false;ELSE RAISE;END IF;
 END;
 IF EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='opportunity' AND r.target_id=p_opportunity AND r.decision IS NOT NULL AND t.kind IN ('AVV','HANDOVER')) THEN can_write:=false;END IF;
 SELECT jsonb_build_object('opportunity',jsonb_build_object('id',o.id,'reference',o.code,'title',o.title),'canWrite',can_write,'needPeriodV1',true,
 'requirements',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.code) FROM p6one_delivery.business_requirements r WHERE r.organization_id=p_tenant AND r.opportunity_id=p_opportunity),'[]'),
 'risks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'revision',r.avv_revision,'code',r.code,'title',r.title,'description',r.description,'probability',r.probability,'impact',r.impact,'mitigation_plan',r.mitigation_plan,'review_date',r.review_date,'project_id',r.project_id) ORDER BY r.code) FROM public.project_risks r WHERE r.organization_id=p_tenant AND r.source_opportunity_id=p_opportunity),'[]'),
 'needs',coalesce((SELECT jsonb_agg(jsonb_build_object('id',n.id,'revision',n.avv_revision,'skill_id',n.skill_id,'skill_name',n.skill_name,'required_level',n.required_level,'minimum_people',n.minimum_people,'planned_hours',n.planned_hours,'planned_start_date',n.planned_start_date,'planned_end_date',n.planned_end_date,'justification',n.justification,'project_id',n.project_id) ORDER BY n.created_at) FROM public.project_skill_requirements n WHERE n.organization_id=p_tenant AND n.source_opportunity_id=p_opportunity),'[]'),
 'skills',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'label',s.name) ORDER BY s.name) FROM public.hr_skill_catalog s WHERE s.organization_id=p_tenant AND s.is_active AND s.archived_at IS NULL),'[]')) INTO model
 FROM public.commercial_opportunities o WHERE o.organization_id=p_tenant AND o.id=p_opportunity;
 RETURN model;
END $$;

REVOKE ALL ON FUNCTION p6one_delivery.avv_detail(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.avv_detail(uuid,uuid) TO authenticated;
CREATE FUNCTION public.p6_avv_detail(p_tenant uuid,p_opportunity uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER AS $$
 SELECT p6one_delivery.avv_detail(p_tenant,p_opportunity)
$$;
REVOKE ALL ON FUNCTION public.p6_avv_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_avv_detail(uuid,uuid) TO authenticated;
\ir avv-staffing-provenance.sql
SET fixture.aal='aal2';
SET fixture.resources='on';
SET ROLE authenticated;
SELECT fixture.expect((SELECT count(*) FROM public.commercial_documents)=0 AND (SELECT count(*) FROM public.project_projects)=0);
SELECT fixture.expect(public.p6_avv_detail('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001')
 ->'staffingProvenance'='{"hasNonCancelledOrder":false,"hasTransferredProject":false}'::jsonb);
DO $scope$
BEGIN
 BEGIN
  PERFORM public.p6_avv_detail('20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003');
  RAISE EXCEPTION 'CROSS_TENANT_READ_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.p6_avv_detail('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'OTHER_OPPORTUNITY_READ_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$scope$;
RESET ROLE;
UPDATE public.commercial_documents SET status='PENDING' WHERE id='40000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT fixture.expect((SELECT count(*) FROM public.commercial_documents)=0);
SELECT fixture.expect(public.p6_avv_detail('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001')
 ->'staffingProvenance'='{"hasNonCancelledOrder":true,"hasTransferredProject":false}'::jsonb);
RESET ROLE;
UPDATE public.commercial_documents SET status='CANCELLED' WHERE id='40000000-0000-4000-8000-000000000001';
INSERT INTO public.project_projects VALUES
 ('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','opportunity',now());
SET ROLE authenticated;
SELECT fixture.expect((SELECT count(*) FROM public.project_projects)=0);
SELECT fixture.expect(public.p6_avv_detail('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001')
 ->'staffingProvenance'='{"hasNonCancelledOrder":false,"hasTransferredProject":true}'::jsonb);
SET fixture.aal='aal1';
SELECT fixture.expect(NOT (public.p6_avv_detail('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001') ? 'staffingProvenance'));
SET fixture.aal='aal2';
SET fixture.resources='off';
SELECT fixture.expect(NOT (public.p6_avv_detail('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001') ? 'staffingProvenance'));
RESET ROLE;
\ir avv-staffing-provenance-rollback.sql
SET fixture.resources='on';
SET ROLE authenticated;
SELECT fixture.expect(NOT (public.p6_avv_detail('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001') ? 'staffingProvenance'));
SELECT fixture.expect(public.p6_avv_detail('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001')
 ->'needs'->0->>'planned_start_date'='2027-01-11');
RESET ROLE;
SELECT fixture.expect((SELECT count(*) FROM public.project_projects)=3 AND (SELECT count(*) FROM public.commercial_documents)=3);
SELECT 'AVV_STAFFING_PROVENANCE_PG_PASS';
