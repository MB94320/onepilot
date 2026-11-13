-- V18 | Candidat de reprise des seules projections de lecture Qualité / Projet.
-- Banc isolé de validation uniquement, après autorisation. Aucun objet actif
-- sur Founder. ROLLBACK explicite en fin de fichier. Aucun DML ni backfill.
-- Sources : migrations 20261012141807, 20261012152918, 20261013062544,
-- 20261013114645, 20261013210602 et 20261013222310. La version complète des
-- workflows Gouvernance, Exigences et clôture requiert son lot canonique.
-- Préflight : comparer les colonnes et contraintes du clone au catalogue Founder.
-- Vérifier les appels sous une session normale READ, le refus sans rôle et le
-- refus inter-tenant dans le clone avant toute demande de GO spécifique.
BEGIN;
DO $preflight$
BEGIN
 IF to_regprocedure('p6one_delivery.target_guard(uuid,text,uuid,text)') IS NULL
 OR to_regprocedure('p6one_delivery.project_gate_snapshot(uuid,uuid,text)') IS NULL THEN
  RAISE EXCEPTION 'ATLAS_CANONICAL_AUTHORITY_OR_GATE_SNAPSHOT_MISSING';
 END IF;
 IF to_regclass('p6one_delivery.business_requirements') IS NOT NULL
 OR to_regclass('p6one_delivery.project_governance_versions') IS NOT NULL
 OR to_regprocedure('public.p6_project_record_detail(uuid,uuid)') IS NOT NULL
 OR to_regprocedure('public.p6_project_requirement_detail(uuid,uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'ATLAS_CANDIDATE_REQUIRES_ABSENT_PROJECTIONS';
 END IF;
END;
$preflight$;

CREATE TABLE p6one_delivery.business_requirements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 opportunity_id uuid NOT NULL REFERENCES public.commercial_opportunities(id),
 project_id uuid REFERENCES public.project_projects(id),
 code text NOT NULL,title text NOT NULL,description text NOT NULL DEFAULT '',
 acceptance_criteria text NOT NULL,source_reference text NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by uuid NOT NULL REFERENCES auth.users(id),updated_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 UNIQUE(organization_id,opportunity_id,code)
);
ALTER TABLE p6one_delivery.business_requirements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_delivery.business_requirements FROM PUBLIC,anon,authenticated;

CREATE TABLE p6one_delivery.project_governance_versions (
 id uuid PRIMARY KEY REFERENCES public.document_versions(id),
 document_id uuid NOT NULL REFERENCES public.platform_document_catalog(id),
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 project_id uuid NOT NULL REFERENCES public.project_projects(id),
 kind text NOT NULL CHECK(kind IN ('KOM','RDL','RETEX')),
 version integer NOT NULL CHECK(version>0),
 source_version_id uuid REFERENCES p6one_delivery.project_governance_versions(id),
 content jsonb NOT NULL CHECK(jsonb_typeof(content)='object'),snapshot jsonb NOT NULL,
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','VALIDATED')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_by uuid NOT NULL REFERENCES auth.users(id),updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 validated_by uuid REFERENCES auth.users(id),validated_at timestamptz,
 reason text NOT NULL CHECK(btrim(reason)<>''),
 CHECK((status='DRAFT' AND validated_by IS NULL AND validated_at IS NULL)
 OR (status='VALIDATED' AND validated_by IS NOT NULL AND validated_at IS NOT NULL)),
 UNIQUE(organization_id,project_id,kind,version)
);
ALTER TABLE p6one_delivery.project_governance_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON p6one_delivery.project_governance_versions FROM PUBLIC,anon,authenticated;
COMMENT ON TABLE p6one_delivery.project_governance_versions IS
 'Private typed extension of canonical DOCUMENT/DOCUMENT_VERSION; no parallel document or resource master.';

ALTER TABLE p6one_delivery.project_governance_versions DROP CONSTRAINT project_governance_versions_kind_check;
ALTER TABLE p6one_delivery.project_governance_versions ADD CONSTRAINT project_governance_versions_kind_check CHECK(kind IN ('KOM','RDL','RETEX','BASELINE'));
CREATE FUNCTION p6one_delivery.governance_snapshot(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE sql SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('schemaVersion',2,'capturedAt',clock_timestamp(),
 'project',jsonb_build_object('id',p.id,'code',p.code,'name',p.name,'description',p.description,'startDate',p.start_date,'endDate',p.end_date,'sourceId',p.source_id,'opportunityId',p.opportunity_id),
 'budget',jsonb_build_object('currency',p.currency,'budget',p.budget_amount,'sold',p.sold_amount,'baselineBudget',p.baseline_budget),
 'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'code',t.code,'wbs',t.wbs_code,'name',t.name,'startDate',t.start_date,'dueDate',t.due_date,'plannedHours',t.planned_hours,'responsibleId',t.assignee_employee_id) ORDER BY t.wbs_code,t.id) FROM public.project_tasks t WHERE t.organization_id=p_tenant AND t.project_id=p_project AND t.archived_at IS NULL),'[]'),
 'dependencies',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'predecessor',d.predecessor_task_id,'successor',d.successor_task_id,'type',d.dependency_type,'lagDays',d.lag_days) ORDER BY d.id) FROM public.project_dependencies d WHERE d.organization_id=p_tenant AND d.project_id=p_project),'[]'),
 'milestones',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'code',m.code,'name',m.name,'plannedDate',m.planned_date,'forecastDate',m.forecast_date,'status',m.status,'ownerId',m.owner_employee_id) ORDER BY m.code,m.id) FROM public.project_milestones m WHERE m.organization_id=p_tenant AND m.project_id=p_project AND m.archived_at IS NULL),'[]'),
 'deliverables',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'code',d.code,'name',d.name,'taskId',d.task_id,'milestoneId',d.milestone_id,'plannedDate',d.planned_date,'replannedDate',d.replanned_date,'status',d.status,'acceptanceCriteria',d.acceptance_criteria) ORDER BY d.code,d.id) FROM public.project_deliverables d WHERE d.organization_id=p_tenant AND d.project_id=p_project AND d.archived_at IS NULL),'[]'),
 'staffing',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'taskId',s.task_id,'needId',s.staffing_need_id,'resourceId',s.employee_id,'startDate',s.start_date,'endDate',s.end_date,'hours',s.planned_hours,'allocation',s.allocation_percent,'status',s.assignment_status) ORDER BY s.id) FROM public.project_staffing_assignments s WHERE s.organization_id=p_tenant AND s.project_id=p_project),'[]'),
 'requirements',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'title',r.title,'revision',r.revision,'sourceReference',r.source_reference,'acceptanceCriteria',r.acceptance_criteria) ORDER BY r.code,r.id) FROM p6one_delivery.business_requirements r WHERE r.organization_id=p_tenant AND r.project_id=p_project),'[]'),
 'risks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'title',r.title,'status',r.status,'probability',r.probability,'impact',r.impact,'residualProbability',r.residual_probability,'residualImpact',r.residual_impact) ORDER BY r.id) FROM public.project_risks r WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.archived_at IS NULL),'[]'),
 'financePeriods',coalesce((SELECT jsonb_agg(jsonb_build_object('id',f.id,'start',f.period_start,'end',f.period_end,'baselineBudget',f.baseline_budget,'forecastSales',f.forecast_production_amount,'forecastCost',f.forecast_cost_amount,'forecastInvoice',f.forecast_invoice_amount,'invoiced',f.invoiced_amount,'actualCost',f.actual_cost) ORDER BY f.period_start,f.id) FROM public.project_financial_periods f WHERE f.organization_id=p_tenant AND f.project_id=p_project AND f.archived_at IS NULL),'[]'),
 'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status,'ownerId',a.owner_employee_id,'dueDate',a.due_date) ORDER BY a.code,a.id) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL),'[]'),
 'launchReview',(SELECT jsonb_build_object('id',r.id,'decision',r.decision,'score',r.score,'actorId',r.reviewer_id,'decidedAt',r.decided_at,'reason',r.reason) FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='LAUNCH' ORDER BY r.created_at DESC,r.id DESC LIMIT 1))
 FROM public.project_projects p WHERE p.organization_id=p_tenant AND p.id=p_project;
$$;

REVOKE ALL ON FUNCTION p6one_delivery.governance_snapshot(uuid,uuid) FROM PUBLIC,anon,authenticated;

ALTER TABLE p6one_delivery.business_requirements ALTER COLUMN opportunity_id DROP NOT NULL;
ALTER TABLE p6one_delivery.business_requirements ADD CONSTRAINT requirement_parent_required CHECK(opportunity_id IS NOT NULL OR project_id IS NOT NULL);
ALTER TABLE p6one_delivery.business_requirements
 ADD COLUMN category text NOT NULL DEFAULT 'functional' CHECK(category IN ('functional','technical','quality','contractual','documentation','other')),
 ADD COLUMN criticality text NOT NULL DEFAULT 'normal' CHECK(criticality IN ('normal','major','critical')),
 ADD COLUMN company_response text NOT NULL DEFAULT '',
 ADD COLUMN treatment_status text NOT NULL DEFAULT 'unprocessed' CHECK(treatment_status IN ('unprocessed','analyzed','in_progress','treated')),
 ADD COLUMN conformity text NOT NULL DEFAULT 'unassessed' CHECK(conformity IN ('unassessed','compliant','partial','non_compliant','not_applicable')),
 ADD COLUMN evidence_reference text NOT NULL DEFAULT '',
 ADD COLUMN project_comment text NOT NULL DEFAULT '',
 ADD COLUMN owner_resource_id uuid REFERENCES public.hr_employees(id),
 ADD COLUMN task_id uuid REFERENCES public.project_tasks(id),
 ADD COLUMN deliverable_id uuid REFERENCES public.project_deliverables(id),
 ADD COLUMN gate_review_id uuid REFERENCES p6one_delivery.gate_reviews(id),
 ADD COLUMN evaluation_revision integer NOT NULL DEFAULT 1 CHECK(evaluation_revision>0);
CREATE UNIQUE INDEX requirement_project_code ON p6one_delivery.business_requirements(organization_id,project_id,code) WHERE project_id IS NOT NULL;
CREATE INDEX requirement_owner_ref ON p6one_delivery.business_requirements(owner_resource_id) WHERE owner_resource_id IS NOT NULL;
CREATE INDEX requirement_task_ref ON p6one_delivery.business_requirements(task_id) WHERE task_id IS NOT NULL;
CREATE INDEX requirement_delivery_ref ON p6one_delivery.business_requirements(deliverable_id) WHERE deliverable_id IS NOT NULL;
CREATE INDEX requirement_gate_ref ON p6one_delivery.business_requirements(gate_review_id) WHERE gate_review_id IS NOT NULL;

-- Defense in depth, including writes by other privileged canonical commands.
CREATE FUNCTION p6one_delivery.requirement_project_integrity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.project_id IS NOT NULL THEN
  IF (NEW.organization_id,NEW.project_id,NEW.opportunity_id,NEW.code) IS DISTINCT FROM (OLD.organization_id,OLD.project_id,OLD.opportunity_id,OLD.code) THEN RAISE EXCEPTION 'IMMUTABLE_REQUIREMENT_ORIGIN';END IF;
  IF OLD.opportunity_id IS NOT NULL AND (NEW.title,NEW.description,NEW.acceptance_criteria,NEW.source_reference,NEW.revision) IS DISTINCT FROM (OLD.title,OLD.description,OLD.acceptance_criteria,OLD.source_reference,OLD.revision) THEN RAISE EXCEPTION 'REQUIREMENT_SOURCE_FROZEN';END IF;
 END IF;
 IF NEW.project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_projects WHERE id=NEW.project_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.opportunity_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.commercial_opportunities WHERE id=NEW.opportunity_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.owner_resource_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_employees WHERE id=NEW.owner_resource_id AND organization_id=NEW.organization_id) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.task_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_tasks WHERE id=NEW.task_id AND project_id=NEW.project_id AND organization_id=NEW.organization_id AND archived_at IS NULL) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.deliverable_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.project_deliverables WHERE id=NEW.deliverable_id AND project_id=NEW.project_id AND organization_id=NEW.organization_id AND archived_at IS NULL AND (NEW.task_id IS NULL OR task_id=NEW.task_id)) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 IF NEW.gate_review_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM p6one_delivery.gate_reviews WHERE id=NEW.gate_review_id AND organization_id=NEW.organization_id AND ((target_type='project' AND target_id=NEW.project_id) OR (target_type='deliverable' AND target_id=NEW.deliverable_id))) THEN RAISE EXCEPTION 'TENANT_DENIED' USING ERRCODE='42501';END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.requirement_project_integrity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER requirement_project_integrity BEFORE INSERT OR UPDATE ON p6one_delivery.business_requirements FOR EACH ROW EXECUTE FUNCTION p6one_delivery.requirement_project_integrity();

-- Private master has no direct application table grant. Existing project READ /
-- WRITE policy remains authoritative; these scoped RPCs do not grant any role.
CREATE FUNCTION p6one_delivery.project_requirement_detail(p_tenant uuid,p_project uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE can_write boolean:=false;model jsonb;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF EXISTS(SELECT 1 FROM public.project_projects WHERE id=p_project AND organization_id=p_tenant AND (status IN ('closed','cancelled','archived') OR archived_at IS NOT NULL)) THEN can_write:=false;END IF;
 SELECT jsonb_build_object('canWrite',can_write,
 'requirements',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.code) FROM p6one_delivery.business_requirements r WHERE organization_id=p_tenant AND project_id=p_project),'[]'),
 'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name) FROM public.hr_employees e WHERE organization_id=p_tenant),'[]'),
 'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'label',t.code||' · '||t.name) ORDER BY t.code) FROM public.project_tasks t WHERE organization_id=p_tenant AND project_id=p_project AND archived_at IS NULL),'[]'),
 'deliverables',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'label',d.code||' · '||d.name,'task_id',d.task_id,'validation',d.internal_validation_status,'acceptance',d.acceptance_decision,'acceptance_date',d.accepted_date,'evidence',d.evidence_url) ORDER BY d.code) FROM public.project_deliverables d WHERE organization_id=p_tenant AND project_id=p_project AND archived_at IS NULL),'[]'),
 'gates',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'label',t.title||' · '||coalesce(r.decision,'En préparation'),'target_type',r.target_type,'target_id',r.target_id) ORDER BY r.created_at DESC) FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND ((r.target_type='project' AND r.target_id=p_project) OR (r.target_type='deliverable' AND EXISTS(SELECT 1 FROM public.project_deliverables d WHERE d.id=r.target_id AND d.organization_id=p_tenant AND d.project_id=p_project)))),'[]')) INTO model;
 RETURN model;
END $$;
REVOKE ALL ON FUNCTION p6one_delivery.project_requirement_detail(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION p6one_delivery.project_requirement_detail(uuid,uuid) TO authenticated;
CREATE FUNCTION public.p6_project_requirement_detail(p_tenant uuid,p_project uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.project_requirement_detail(p_tenant,p_project) $$;
REVOKE ALL ON FUNCTION public.p6_project_requirement_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_project_requirement_detail(uuid,uuid) TO authenticated;

CREATE FUNCTION p6one_delivery.project_closeout_unresolved(p_tenant uuid,p_project uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL AND a.priority='critical' AND a.status NOT IN ('cancelled','archived') AND NOT (
  a.status='closed' AND coalesce(a.closure_validated,false) AND a.closure_validated_by IS NOT NULL AND a.closure_validated_at IS NOT NULL AND a.closed_at IS NOT NULL AND coalesce(nullif(btrim(a.proof_reference),''),nullif(btrim(a.evidence_url),'')) IS NOT NULL))
 OR EXISTS(SELECT 1 FROM p6one_delivery.business_requirements r WHERE r.organization_id=p_tenant AND r.project_id=p_project AND r.criticality='critical' AND r.conformity NOT IN ('compliant','not_applicable'))
 OR EXISTS(SELECT 1 FROM public.project_nonconformities n WHERE n.organization_id=p_tenant AND n.project_id=p_project AND n.archived_at IS NULL AND n.status NOT IN ('closed','completed','cancelled'))
 OR NOT EXISTS(SELECT 1 FROM p6one_delivery.project_governance_versions v WHERE v.organization_id=p_tenant AND v.project_id=p_project AND v.kind='RETEX' AND v.status='VALIDATED');
$$;

REVOKE ALL ON FUNCTION p6one_delivery.project_closeout_unresolved(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION p6one_delivery.governance_detail(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE versions jsonb;can_write boolean:=false;can_approve boolean:=false;closure jsonb;unresolved boolean;
BEGIN
 PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'READ');
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'WRITE');can_write:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM p6one_delivery.target_guard(p_tenant,'project',p_project,'APPROVE');can_approve:=true;EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.kind,v.version DESC),'[]') INTO versions FROM p6one_delivery.project_governance_versions v WHERE organization_id=p_tenant AND project_id=p_project;
 SELECT jsonb_build_object('id',r.id,'decision',r.decision,'score',r.score,'createdAt',r.created_at,'reviewerId',r.reviewer_id,'fresh',r.economic_snapshot=p6one_delivery.project_gate_snapshot(p_tenant,p_project,'CLOSURE')) INTO closure
 FROM p6one_delivery.gate_reviews r JOIN p6one_delivery.gate_templates t ON t.id=r.template_id WHERE r.organization_id=p_tenant AND r.target_type='project' AND r.target_id=p_project AND t.kind='CLOSURE' ORDER BY r.created_at DESC,r.revision DESC,r.id DESC LIMIT 1;
 unresolved:=p6one_delivery.project_closeout_unresolved(p_tenant,p_project);
 RETURN jsonb_build_object('projectRecordsV1',true,'canWrite',can_write,'canApprove',can_approve,'versions',versions,'currentSnapshot',p6one_delivery.governance_snapshot(p_tenant,p_project),
 'closeout',jsonb_build_object('review',closure,'unresolved',unresolved,'canClose',coalesce(closure->>'decision'='GO' AND (closure->>'fresh')::boolean AND NOT unresolved,false)),
 'people',coalesce((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',concat_ws(' ',e.first_name,e.last_name)) ORDER BY e.last_name,e.first_name) FROM public.hr_employees e WHERE e.organization_id=p_tenant AND e.is_active),'[]'),
 'actions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'code',a.code,'title',a.title,'status',a.status) ORDER BY a.code) FROM public.project_actions a WHERE a.organization_id=p_tenant AND a.project_id=p_project AND a.archived_at IS NULL),'[]'));
END $$;

REVOKE ALL ON FUNCTION p6one_delivery.governance_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION p6one_delivery.governance_detail(uuid,uuid) TO authenticated;
CREATE FUNCTION public.p6_project_record_detail(p_tenant uuid,p_project uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT p6one_delivery.governance_detail($1,$2);$$;
REVOKE ALL ON FUNCTION public.p6_project_record_detail(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.p6_project_record_detail(uuid,uuid) TO authenticated;

ROLLBACK;
