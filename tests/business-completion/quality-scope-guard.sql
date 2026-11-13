-- Delta-only proof on the PG17.6 local clone; no persisted QA objects or production writes.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"5aa2ba65-467d-42c3-a1bf-bf36331d6afb","role":"authenticated","aal":"aal2"}',true);
DO $test$
DECLARE tenant uuid:='a5700000-0000-4000-8000-000000000001'; project uuid:='7414c12d-a00e-4450-821f-7f09455b868e'; record uuid:=gen_random_uuid(); n integer; denied boolean;
BEGIN
 INSERT INTO public.project_risks(id,organization_id,project_id,code,title,category,risk_type,status,probability,impact)
 VALUES(record,tenant,project,'QA-SCOPE-'||record,'Fixture QA transactionnelle','project','threat','open',2,2);
 BEGIN UPDATE public.project_risks SET project_id=gen_random_uuid() WHERE id=record; RAISE EXCEPTION 'DENIAL_EXPECTED';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM NOT IN ('QUALITY_PROJECT_SCOPE_DENIED','QUALITY_SCOPE_IMMUTABLE') THEN RAISE; END IF; END;
 -- No APPROVE escalation: an existing WRITE-only actor cannot accept a critical risk.
 PERFORM set_config('request.jwt.claims','{"sub":"bbd4e1cb-208d-430e-ab55-d4f278da415c","role":"authenticated","aal":"aal2"}',true);
 BEGIN UPDATE public.project_risks SET probability=4,impact=4,status='accepted',response_strategy='accept',mitigation_plan='Fixture QA refus attendue' WHERE id=record; GET DIAGNOSTICS n=ROW_COUNT; IF n>0 THEN RAISE EXCEPTION 'APPROVE_DENIAL_EXPECTED'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM NOT IN ('QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED','QUALITY_WRITE_DENIED') THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claims','{"sub":"15100175-5ce3-4e72-bd54-d4f9edf5f21f","role":"authenticated","aal":"aal2"}',true);
 BEGIN UPDATE public.project_risks SET title='Unauthorized change' WHERE id=record; GET DIAGNOSTICS n=ROW_COUNT; IF n>0 THEN RAISE EXCEPTION 'WRITE_DENIAL_EXPECTED'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM NOT IN ('QUALITY_WRITE_DENIED','row-level security') THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1"}',true);
 BEGIN INSERT INTO public.project_risks(organization_id,project_id,code,title,category,risk_type,status,probability,impact) VALUES(tenant,project,'QA-ANON-'||record,'Denied QA','project','threat','open',1,1); RAISE EXCEPTION 'ANONYMOUS_DENIAL_EXPECTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'QUALITY_SCOPE_DELTA: immutable scope, permission, approval, anonymous deny PASS';
END;$test$;
ROLLBACK;
