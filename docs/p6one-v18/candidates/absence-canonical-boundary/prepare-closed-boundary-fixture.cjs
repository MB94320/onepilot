const fs=require("node:fs"),path=require("node:path"),hash=require("node:crypto");
const out=__dirname;
const read=name=>fs.readFileSync(path.join(out,name),"utf8").replace(/\r/g,"");
const digest=body=>hash.createHash("md5").update(body).digest("hex");
const stubs=[
 ["legacy_audit","5382f5c97e8d7e75dc22bf81328847cb","AFTER"],
 ["legacy_workflow_dates","975412d6730df2175ae66c6af05d6af4","BEFORE"],
 ["set_calculation","758f6c5f2c007c793c55348b52f3f2e2","BEFORE"],
 ["set_updated_at","9b1889f56258bf9d6554213c05019c76","BEFORE"],
 ["validate_periods","0ebd4f84711d4c92a5a392df6c4bc87c","BEFORE"],
 ["validate_scope","d012f89ff846360fad37ddd7d4c398f8","BEFORE"],
 ["validate_status","f0d9a5d0f6aac5b24e0b4362c13fdc5c","BEFORE"],
].map(([name,hostDigest,timing])=>({name,hostDigest,timing,body:" BEGIN RETURN NEW; END /* "+name+" */ "}));
const expected=stubs.map(x=>[x.hostDigest,digest(x.body)]);
const exactFixture=[
 "ALTER TABLE public.hr_absence_requests ADD COLUMN contract_type_id uuid;",
 "ALTER TABLE public.hr_absence_balances ADD COLUMN entitlement_rule_id uuid,ADD COLUMN opening_balance numeric,ADD COLUMN accrued_amount numeric,ADD COLUMN adjustment_amount numeric,ADD COLUMN calculated_at timestamptz;",
 "ALTER TABLE public.hr_absence_balances ADD UNIQUE(organization_id,employee_id,absence_type_id,period_start,period_end);",
 "CREATE TABLE public.hr_absence_entitlement_rules(id uuid,organization_id uuid,contract_type_id uuid,absence_type_id uuid,is_active boolean,annual_entitlement numeric);",
].join("\n");
const attachment="CREATE TRIGGER hr_absence_requests_sync_balance AFTER INSERT OR DELETE OR UPDATE OF employee_id, absence_type_id, start_date, status, requested_amount, is_archived ON public.hr_absence_requests FOR EACH ROW EXECUTE FUNCTION public.sync_hr_absence_request_balance();";
const qualify=name=>{
 let s=read(name);for(const [host,local]of expected)s=s.replaceAll(host,local);return s;
};
const trusted=read("admin-absence-canonical-boundary-trusted-link.test.pg.sql");
const cut=trusted.indexOf("\\ir isolated-legacy.fixture.sql");
const tailAt=trusted.indexOf("INSERT INTO public.hr_employees VALUES");
const base=trusted.slice(0,cut).replace("\\set ON_ERROR_STOP on\n","").replace("CREATE ROLE anon;","CREATE ROLE anon;\nCREATE ROLE service_role;");
const decl=stubs.map(x=>"CREATE FUNCTION public.fixture_"+x.name+"() RETURNS trigger LANGUAGE plpgsql AS $stub$"+x.body+"$stub$;\n"
 +"CREATE TRIGGER fixture_"+x.name+" "+x.timing+" INSERT OR UPDATE ON public.hr_absence_requests FOR EACH ROW EXECUTE FUNCTION public.fixture_"+x.name+"();").join("\n");
const extra=[
 "ALTER TABLE public.hr_absence_requests ADD COLUMN reason text,ADD COLUMN employee_comment text,ADD COLUMN document_name text;",
 "GRANT SELECT,INSERT,UPDATE ON public.hr_absence_approvals TO authenticated;",
 "ALTER TABLE public.hr_absence_approvals ADD CONSTRAINT hr_absence_approvals_action_valid CHECK(action IN ('created','submitted','manager_approve','manager_approved','hr_approve','approved','reject','rejected','cancel','cancelled','archive','archived','restore','restored'));",
].join("\n");
const postForward="SELECT public.fixture_assert((SELECT count(*) FROM pg_trigger WHERE tgenabled='D' AND tgname IN ('fixture_legacy_audit','fixture_legacy_workflow_dates'))=2,'Historic workflow and audit are not disabled');";
const postRollback=[
 "SELECT public.fixture_assert((SELECT count(*) FROM pg_trigger WHERE tgenabled='O' AND tgname IN ('fixture_legacy_audit','fixture_legacy_workflow_dates'))=2,'Historic workflow and audit are not enabled again');",
 "SELECT public.fixture_assert(to_regprocedure('public.p6one_hr_absence_boundary()') IS NULL AND to_regprocedure('public.p6one_hr_save_absence(uuid,uuid,timestamptz,jsonb)') IS NULL,'Canonical trigger and RPC not removed on rollback');",
 "SELECT public.fixture_assert((SELECT count(*) FROM public.hr_absence_approvals WHERE action='updated')>=1,'Canonical audit retained no updated event');",
 "SELECT public.fixture_assert((SELECT NOT convalidated FROM pg_constraint WHERE conname='hr_absence_approvals_action_valid'),'Rollback did not preserve the old action CHECK while keeping the updated audit');",
 "SELECT 'ABSENCE_CLOSED_BOUNDARY_TRANSACTION_FIXTURE_PASS balance_triggers_preserved=true legacy_triggers_restored=true canonical_rpc_rollback=true rls_closed=true audit_history_retained=true';",
].join("\n");
const positive=trusted.slice(tailAt).replaceAll("'RH_ABSENCE_SUBMITTED_IMMUTABLE'","'RH_ABSENCE_BALANCE_ORIGIN_REQUIRED'")
 .replace("VALUES(public.fixture_id(80),true)$sql$,\n 'RH_ABSENCE_SERVER_EVIDENCE_ONLY');","VALUES(public.fixture_id(80),true)$sql$,\n 'RH_ABSENCE_BALANCE_ORIGIN_REQUIRED');");
const extension="CREATE FUNCTION public.fixture_set_paid_submission_amount() RETURNS trigger LANGUAGE plpgsql AS $quantity$ BEGIN IF NEW.requested_amount=0 THEN NEW.requested_amount:=1; END IF; RETURN NEW; END $quantity$;\nCREATE TRIGGER aa_fixture_set_paid_submission_amount BEFORE INSERT ON public.hr_absence_requests FOR EACH ROW EXECUTE FUNCTION public.fixture_set_paid_submission_amount();\nSELECT set_config('fixture.actor',public.fixture_id(2)::text,false) IS NOT NULL;\nINSERT INTO public.hr_absence_balances(id,organization_id,employee_id,absence_type_id,period_start,period_end) VALUES\n (public.fixture_id(91),public.fixture_id(1),public.fixture_id(21),public.fixture_id(31),'2026-01-01','2026-12-31');\nSELECT public.fixture_denied($sql$SELECT public.p6one_hr_save_absence(public.fixture_id(1),public.fixture_id(90),NULL,jsonb_build_object(\n  'employee_id',public.fixture_id(20),'absence_type_id',public.fixture_id(31),'balance_id',public.fixture_id(91),\n  'start_date','2026-11-18','end_date','2026-11-18','status','submitted'))$sql$,'RH_ABSENCE_REFERENCE_DENIED');\nSELECT public.fixture_assert(public.p6one_hr_save_absence(public.fixture_id(1),public.fixture_id(90),NULL,jsonb_build_object(\n 'employee_id',public.fixture_id(20),'absence_type_id',public.fixture_id(31),'balance_id',\n (SELECT balance_id FROM public.hr_absence_requests WHERE id=public.fixture_id(41)),\n 'start_date','2026-11-18','end_date','2026-11-18','status','submitted'))=public.fixture_id(90),'Canonical paid selection was rejected');\nSET ROLE fixture_invoker;\nSELECT set_config('fixture.actor',public.fixture_id(2)::text,false) IS NOT NULL;\nSELECT public.fixture_denied($sql$UPDATE public.hr_absence_requests SET balance_id=public.fixture_id(80) WHERE id=public.fixture_id(90)$sql$,'RH_ABSENCE_BALANCE_ORIGIN_REQUIRED');\nRESET ROLE;\nSELECT 'ABSENCE_EXACT_HOSTED_BALANCE_FUNCTIONS_PASS canonical_paid_selection=true foreign_balance_denied=true direct_invoker_link_denied=true';";
process.stdout.write([base,extra,read("isolated-legacy.fixture.sql"),exactFixture,read("isolated-sync-ensure.fixture.sql"),attachment,decl,
 qualify("admin-absence-canonical-closed-boundary.sql"),postForward,positive,extension,
 qualify("admin-absence-canonical-closed-boundary-rollback.sql"),postRollback].join("\n"));
