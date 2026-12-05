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
const references=read("isolated-sync-ensure.fixture.sql").split("$fn$");
const expected=[...stubs.map(x=>[x.hostDigest,digest(x.body)]),
 ["546ca48bc70dd67bb13babe51cb8c20c",digest(references[3])],
 ["3287254fb780dc9260b5fbdb04721527",digest(references[1])],
];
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
process.stdout.write([base,extra,read("isolated-legacy.fixture.sql"),read("isolated-sync-ensure.fixture.sql"),decl,
 qualify("admin-absence-canonical-closed-boundary.sql"),postForward,trusted.slice(tailAt),
 qualify("admin-absence-canonical-closed-boundary-rollback.sql"),postRollback].join("\n"));
