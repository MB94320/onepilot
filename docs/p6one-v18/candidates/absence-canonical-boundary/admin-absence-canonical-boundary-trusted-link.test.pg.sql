\set ON_ERROR_STOP on
-- Isolated authorization proof with exact canonical boundary and audit functions.
-- No user-table RLS policy, Auth account or hosted service is used.
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
 AS $$ SELECT nullif(current_setting('fixture.actor',true),'')::uuid $$;
CREATE FUNCTION public.fixture_id(n int) RETURNS uuid LANGUAGE sql IMMUTABLE
 AS $$ SELECT ('47000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid $$;
CREATE FUNCTION public.p6one_authorize(org uuid,module text,permission text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT org=public.fixture_id(1) AND module='resources'
   AND CASE permission
    WHEN 'WRITE' THEN auth.uid() IN (public.fixture_id(2),public.fixture_id(3),public.fixture_id(4))
    WHEN 'VALIDATE' THEN auth.uid()=public.fixture_id(3)
    WHEN 'APPROVE' THEN auth.uid()=public.fixture_id(4)
    ELSE false END
$$;
CREATE FUNCTION public.fixture_assert(condition boolean,context text) RETURNS void
 LANGUAGE plpgsql AS $$BEGIN IF condition IS DISTINCT FROM true THEN RAISE EXCEPTION '%',context; END IF; END$$;
CREATE FUNCTION public.fixture_denied(command text, expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE command;
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM=expected THEN RETURN; END IF;
  RAISE;
 END;
 RAISE EXCEPTION 'expected denial: %',expected;
END $$;
CREATE TABLE public.hr_employees(id uuid PRIMARY KEY,organization_id uuid NOT NULL,user_id uuid);
CREATE TABLE public.hr_absence_types(id uuid PRIMARY KEY,organization_id uuid NOT NULL,code text NOT NULL,
 category text,is_paid boolean,is_active boolean NOT NULL,requires_document boolean NOT NULL DEFAULT false,
 requires_manager_approval boolean NOT NULL DEFAULT true);
CREATE TABLE public.hr_absence_balances(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,employee_id uuid NOT NULL,absence_type_id uuid NOT NULL,
 period_start date NOT NULL,period_end date NOT NULL,consumed_amount numeric DEFAULT 0,pending_amount numeric DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),annual_entitlement numeric DEFAULT 0,
 UNIQUE(organization_id,employee_id,absence_type_id,period_start));
CREATE TABLE public.hr_absence_requests(
 id uuid PRIMARY KEY,organization_id uuid NOT NULL,employee_id uuid NOT NULL,absence_type_id uuid NOT NULL,
 start_date date NOT NULL,end_date date NOT NULL,start_period text NOT NULL DEFAULT 'full_day',
 end_period text NOT NULL DEFAULT 'full_day',balance_id uuid REFERENCES public.hr_absence_balances(id),
 manager_employee_id uuid,status text NOT NULL,requested_amount numeric NOT NULL DEFAULT 1,
 is_archived boolean DEFAULT false,created_by uuid,created_at timestamptz DEFAULT clock_timestamp(),updated_by uuid,
 updated_at timestamptz DEFAULT clock_timestamp(),manager_reviewed_at timestamptz,manager_reviewed_by uuid,
 hr_reviewed_at timestamptz,hr_reviewed_by uuid,approved_at timestamptz,rejected_at timestamptz,cancelled_at timestamptz,
 archived_at timestamptz,archived_by uuid,submitted_at timestamptz,document_url text,manager_comment text,hr_comment text);
CREATE TABLE public.hr_absence_approvals(organization_id uuid,request_id uuid,action text,previous_status text,next_status text,
 actor_user_id uuid,actor_employee_id uuid,actor_role text,comment text);
CREATE TABLE public.fixture_events(kind text NOT NULL,request_id uuid,balance_id uuid);
ALTER TABLE public.hr_absence_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_absence_approvals ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.hr_absence_requests TO authenticated;

\ir isolated-legacy.fixture.sql
\ir isolated-sync-ensure.fixture.sql
\ir admin-absence-neutral-balance-guard.sql
\ir trusted-link-absence-boundary.fixture.sql
CREATE TRIGGER zz_rh_absence_boundary BEFORE INSERT OR UPDATE ON public.hr_absence_requests
 FOR EACH ROW EXECUTE FUNCTION public.p6one_hr_absence_boundary();
CREATE TRIGGER hr_absence_requests_audit_transition AFTER INSERT OR UPDATE ON public.hr_absence_requests
 FOR EACH ROW EXECUTE FUNCTION public.audit_hr_absence_request_transition();

INSERT INTO public.hr_employees VALUES
 (public.fixture_id(20),public.fixture_id(1),public.fixture_id(2)),(public.fixture_id(21),public.fixture_id(1),public.fixture_id(3)),
 (public.fixture_id(22),public.fixture_id(1),public.fixture_id(4)),(public.fixture_id(23),public.fixture_id(8),public.fixture_id(3));
INSERT INTO public.hr_absence_types VALUES
 (public.fixture_id(30),public.fixture_id(1),'QA-OTHER','other',false,true,false,true),
 (public.fixture_id(31),public.fixture_id(1),'CP','leave',true,true,false,true);
SELECT set_config('fixture.actor',public.fixture_id(2)::text,false) IS NOT NULL;
INSERT INTO public.hr_absence_requests(id,organization_id,employee_id,absence_type_id,start_date,end_date,status)
 VALUES (public.fixture_id(40),public.fixture_id(1),public.fixture_id(20),public.fixture_id(30),'2026-11-17','2026-11-17','submitted');
SELECT public.fixture_denied($sql$UPDATE public.hr_absence_requests SET status='approved' WHERE id=public.fixture_id(40)$sql$,
 'RH_ABSENCE_INDEPENDENT_AUTHORITY_REQUIRED');
SELECT public.fixture_denied($sql$UPDATE public.hr_absence_requests SET manager_reviewed_by=public.fixture_id(3) WHERE id=public.fixture_id(40)$sql$,
 'RH_ABSENCE_SERVER_EVIDENCE_ONLY');
SELECT public.fixture_denied($sql$INSERT INTO public.hr_absence_requests(id,organization_id,employee_id,absence_type_id,start_date,end_date,status)
 VALUES (public.fixture_id(42),public.fixture_id(8),public.fixture_id(23),public.fixture_id(30),'2026-11-17','2026-11-17','submitted')$sql$,
 'RH_ABSENCE_WRITE_DENIED');
SELECT set_config('fixture.actor',public.fixture_id(4)::text,false) IS NOT NULL;
SELECT public.fixture_denied($sql$UPDATE public.hr_absence_requests SET status='approved' WHERE id=public.fixture_id(40)$sql$,
 'RH_ABSENCE_MANAGER_EVIDENCE_REQUIRED');

SELECT set_config('fixture.actor',public.fixture_id(3)::text,false) IS NOT NULL;
UPDATE public.hr_absence_requests SET status='manager_approved' WHERE id=public.fixture_id(40);
SELECT public.fixture_assert((SELECT manager_reviewed_by=public.fixture_id(3) AND manager_reviewed_at IS NOT NULL FROM public.hr_absence_requests WHERE id=public.fixture_id(40)),
 'The manager stamp was not assigned to the actual actor');
SELECT set_config('fixture.actor',public.fixture_id(4)::text,false) IS NOT NULL;
UPDATE public.hr_absence_requests SET status='approved' WHERE id=public.fixture_id(40);
SELECT public.fixture_assert((SELECT hr_reviewed_by=public.fixture_id(4) AND status='approved' AND balance_id IS NULL FROM public.hr_absence_requests WHERE id=public.fixture_id(40)),
 'The HR stamp or neutral balance state was not preserved');
SELECT public.fixture_assert((SELECT array_agg(action ORDER BY ord)=ARRAY['manager_approve','hr_approve'] FROM
 (SELECT action,CASE action WHEN 'manager_approve' THEN 1 ELSE 2 END AS ord FROM public.hr_absence_approvals
  WHERE request_id=public.fixture_id(40) AND action IN ('manager_approve','hr_approve')) s),
 'Canonical audit does not carry both decisions');

-- Stronger table-level proof: no policy was changed.
SET ROLE authenticated;
SELECT public.fixture_assert((SELECT count(*) FROM public.hr_absence_requests)=0,'RLS opened to ordinary actor');
RESET ROLE;


-- The trusted nested update links paid balances without opening the policy.
SELECT set_config('fixture.actor',public.fixture_id(2)::text,false) IS NOT NULL;
INSERT INTO public.hr_absence_requests(id,organization_id,employee_id,absence_type_id,start_date,end_date,status)
 VALUES (public.fixture_id(41),public.fixture_id(1),public.fixture_id(20),public.fixture_id(31),'2026-11-17','2026-11-17','submitted');
SELECT public.fixture_assert((SELECT balance_id IS NOT NULL AND status='submitted' FROM public.hr_absence_requests WHERE id=public.fixture_id(41)),
 'Paid submission has no linked balance');
SELECT public.fixture_assert((SELECT pending_amount=1 FROM public.hr_absence_balances b JOIN public.hr_absence_requests r
 ON r.balance_id=b.id WHERE r.id=public.fixture_id(41)),'Paid submission did not preserve the pending balance');
INSERT INTO public.hr_absence_balances(id,organization_id,employee_id,absence_type_id,period_start,period_end)
 VALUES(public.fixture_id(80),public.fixture_id(1),public.fixture_id(20),public.fixture_id(31),'2026-11-01','2026-11-30');
SELECT public.fixture_denied($sql$UPDATE public.hr_absence_requests SET balance_id=public.fixture_id(80)
 WHERE id=public.fixture_id(41)$sql$,'RH_ABSENCE_SUBMITTED_IMMUTABLE');

-- Isolated test role bypasses table RLS solely to exercise the trigger-depth
-- path under an untrusted SQL current_user. No policy is opened.
CREATE ROLE fixture_invoker BYPASSRLS;
GRANT USAGE ON SCHEMA auth TO fixture_invoker;
GRANT SELECT ON public.hr_employees,public.hr_absence_types,public.hr_absence_balances TO fixture_invoker;
GRANT SELECT,UPDATE ON public.hr_absence_requests TO fixture_invoker;
CREATE TABLE public.fixture_switch(new_balance uuid,change_actor boolean);
GRANT INSERT ON public.fixture_switch TO fixture_invoker;
CREATE FUNCTION public.fixture_untrusted_link() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
 UPDATE public.hr_absence_requests SET balance_id=NEW.new_balance
  WHERE id=public.fixture_id(41);
 RETURN NEW;
END $$;
CREATE TRIGGER fixture_untrusted_link AFTER INSERT ON public.fixture_switch
 FOR EACH ROW EXECUTE FUNCTION public.fixture_untrusted_link();
SET ROLE fixture_invoker;
SELECT public.fixture_denied($sql$INSERT INTO public.fixture_switch VALUES(public.fixture_id(80),false)$sql$,
 'RH_ABSENCE_SUBMITTED_IMMUTABLE');
RESET ROLE;

CREATE OR REPLACE FUNCTION public.fixture_untrusted_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
 UPDATE public.hr_absence_requests SET balance_id=NEW.new_balance, manager_reviewed_by=public.fixture_id(3)
  WHERE id=public.fixture_id(41);
 RETURN NEW;
END $$;
SELECT public.fixture_denied($sql$INSERT INTO public.fixture_switch VALUES(public.fixture_id(80),true)$sql$,
 'RH_ABSENCE_SERVER_EVIDENCE_ONLY');

CREATE OR REPLACE FUNCTION public.fixture_untrusted_link() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
 UPDATE public.hr_absence_requests SET balance_id=NEW.new_balance WHERE id=public.fixture_id(41);
 RETURN NEW;
END $$;
INSERT INTO public.hr_absence_balances(id,organization_id,employee_id,absence_type_id,period_start,period_end)
 VALUES(public.fixture_id(81),public.fixture_id(1),public.fixture_id(20),public.fixture_id(31),'2025-01-01','2025-12-31');
SELECT public.fixture_denied($sql$INSERT INTO public.fixture_switch VALUES(public.fixture_id(81),false)$sql$,
 'RH_ABSENCE_SUBMITTED_IMMUTABLE');
SELECT public.fixture_assert((SELECT balance_id NOT IN (public.fixture_id(80),public.fixture_id(81))
 FROM public.hr_absence_requests WHERE id=public.fixture_id(41)),'A refused rebind changed the stored balance');

SELECT set_config('fixture.actor',public.fixture_id(3)::text,false) IS NOT NULL;
UPDATE public.hr_absence_requests SET status='manager_approved' WHERE id=public.fixture_id(41);
SELECT set_config('fixture.actor',public.fixture_id(4)::text,false) IS NOT NULL;
UPDATE public.hr_absence_requests SET status='approved' WHERE id=public.fixture_id(41);
SELECT public.fixture_assert((SELECT consumed_amount=1 AND pending_amount=0 FROM public.hr_absence_balances b
 JOIN public.hr_absence_requests r ON r.balance_id=b.id WHERE r.id=public.fixture_id(41)),'Paid approval did not transfer pending to consumed balance');
SELECT 'ABSENCE_CANONICAL_BOUNDARY_TRUSTED_LINK_PASS authority=true audit=true rls_closed=true unpaid_neutral=true paid_legacy_compatibility=true direct_link_denied=true nested_untrusted_denied=true audit_forgery_denied=true wrong_period_denied=true';
