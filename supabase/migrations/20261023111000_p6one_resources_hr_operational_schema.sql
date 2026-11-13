BEGIN;
DO $$ BEGIN
 IF current_setting('p6one.rh_apply_target',true) IS DISTINCT FROM current_database() THEN RAISE EXCEPTION 'RH_EXPLICIT_INSTALL_TARGET_REQUIRED'; END IF;
END $$;
-- Portable product DDL for the existing canonical objects. The schema-only
-- recipe is not the product architecture and no source/QA database is required
-- by this migration. Canonical organizations/hr_employees already own identity.
CREATE TABLE IF NOT EXISTS public.hr_onboarding_plans(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 employee_id uuid NOT NULL REFERENCES public.hr_employees(id) ON DELETE CASCADE,
 manager_employee_id uuid REFERENCES public.hr_employees(id) ON DELETE SET NULL,recruiter_employee_id uuid REFERENCES public.hr_employees(id) ON DELETE SET NULL,
 start_date date,target_end_date date,status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','prepared','in_progress','completed','delayed','cancelled','archived')),
 progress_percent numeric NOT NULL DEFAULT 0,risk_level text NOT NULL DEFAULT 'normal' CHECK(risk_level IN('normal','watch','high')),notes text,
 created_by uuid,updated_by uuid,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),archived_at timestamptz,
 checklist_items jsonb NOT NULL DEFAULT '[]',probation_validation_status text DEFAULT 'to_do',probation_validation_comment text,
 manager_validation_status text DEFAULT 'to_do',hr_validation_status text DEFAULT 'to_do',onboarding_decision_note text,onboarding_risk_comment text,
 decision_score numeric,decision_comment text,risk_comment text
);
CREATE TABLE IF NOT EXISTS public.hr_review_cycles(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 name text NOT NULL,review_type text NOT NULL DEFAULT 'annual' CHECK(review_type IN('annual','professional','objective','mid_year','probation','custom')),
 period_start date,period_end date,status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','open','in_progress','closed','archived')),
 created_by uuid,updated_by uuid,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),archived_at timestamptz
);
CREATE TABLE IF NOT EXISTS public.hr_review_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 cycle_id uuid REFERENCES public.hr_review_cycles(id) ON DELETE CASCADE,employee_id uuid NOT NULL REFERENCES public.hr_employees(id) ON DELETE CASCADE,
 manager_employee_id uuid REFERENCES public.hr_employees(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'in_progress' CHECK(status IN('in_progress','sent_to_manager','manager_approved','hr_provisional','completed','archived')),
 objective_count integer NOT NULL DEFAULT 0,completed_objective_count integer NOT NULL DEFAULT 0,global_rating numeric,employee_comment text,manager_comment text,
 created_by uuid,updated_by uuid,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),archived_at timestamptz,
 review_details jsonb NOT NULL DEFAULT '{}',review_year integer NOT NULL DEFAULT extract(year FROM CURRENT_DATE) CHECK(review_year BETWEEN 2000 AND 2200),
 interview_date date,employee_validated_at timestamptz,sent_to_manager_at timestamptz,manager_validated_at timestamptz,hr_validated_at timestamptz,completed_at timestamptz
);
ALTER TABLE public.hr_review_items ALTER COLUMN status SET DEFAULT 'in_progress';
CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_onboarding_active_employee ON public.hr_onboarding_plans(organization_id,employee_id) WHERE archived_at IS NULL;
-- Fail closed between schema creation and the following workflow migration.
ALTER TABLE public.hr_onboarding_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_review_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_review_cycles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hr_onboarding_plans,public.hr_review_items,public.hr_review_cycles FROM PUBLIC,anon,authenticated;
COMMIT;
