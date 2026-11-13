import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

const source = new URL("../docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql",import.meta.url);
const hash = "701b568c49ff7e7c589d29bb3eefd4b61ff238d44680749cf7adec50b84e01a5";
const tables = ["counters","number_policies","commands","import_batches","quote_versions","margin_policies","costing_versions","order_versions"];
const signatures = [
  ["p6_business_read(uuid,text,integer)","read_model(uuid,text,integer)"],
  ["p6_business_command(uuid,text,uuid,uuid,jsonb,text)","command(uuid,text,uuid,uuid,jsonb,text)"],
  ["p6_order_detail(uuid,uuid,integer)","order_detail(uuid,uuid,integer)"],
  ["p6_costing_detail(uuid,uuid,integer)","costing_detail(uuid,uuid,integer)"],
];
const visible = signatures.flatMap(([api,fn])=>["public."+api,"p6one_delivery."+fn]);

export function commerceCoreSql({allowCloneWorkflows=false}={}) {
  const bytes=readFileSync(source);
  if(createHash("sha256").update(bytes).digest("hex")!==hash)throw Error("Le candidat LOT6B a changé.");
  const lines=bytes.toString("utf8").split(/\r?\n/);
  const part=(from,to)=>lines.slice(from-1,to).join("\n");
  // The three gate tables, target guard and project snapshot already belong to
  // the installed Projet–Qualité package. The source below is their complement.
  const ddl=[
    part(8,32),part(51,82),part(89,92),part(106,117),part(131,205),part(219,285),part(288,909),part(1005,1009),
  ].join("\n");
  if(/^(GRANT|COMMIT|ROLLBACK);?\b/m.test(ddl))throw Error("Frontière transactionnelle Commerce inattendue.");
  const roles="PUBLIC, anon, authenticated, service_role";
  return [
    "BEGIN;",
    "DO $$ BEGIN IF current_database()<>'p6one_demo360_v25' OR EXISTS(SELECT FROM public.organizations) OR EXISTS(SELECT FROM auth.users)",
    "OR to_regprocedure('p6one_delivery.target_guard(uuid,text,uuid,text)') IS NULL",
    "OR to_regprocedure('public.p6_business_read(uuid,text,integer)') IS NOT NULL THEN RAISE EXCEPTION 'DEMO_COMMERCE_PRECONDITION'; END IF; END $$;",
    "GRANT CREATE ON SCHEMA public TO postgres;",
    "SET LOCAL ROLE postgres;",
    "SET LOCAL check_function_bodies=on;",
    ddl,
    ...tables.map(t=>"ALTER TABLE p6one_delivery."+t+" ENABLE ROW LEVEL SECURITY;"),
    "REVOKE ALL ON ALL TABLES IN SCHEMA p6one_delivery FROM "+roles+";",
    "REVOKE ALL ON ALL SEQUENCES IN SCHEMA p6one_delivery FROM "+roles+";",
    "REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_delivery FROM "+roles+";",
    "REVOKE ALL ON FUNCTION "+signatures.map(([api])=>"public."+api).join(",")+",public.p6_import_validate(uuid,jsonb) FROM "+roles+";",
    ...(allowCloneWorkflows?[
      "GRANT USAGE ON SCHEMA p6one_delivery TO authenticated;",
      "GRANT EXECUTE ON FUNCTION "+visible.join(",")+" TO authenticated;",
    ]:[]),
    "RESET ROLE;",
    "REVOKE CREATE ON SCHEMA public FROM postgres;",
    "DO $$ BEGIN IF EXISTS(SELECT FROM pg_class c WHERE c.relnamespace='p6one_delivery'::regnamespace AND c.relkind IN ('r','p')",
    "AND (NOT c.relrowsecurity OR has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES') OR has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) THEN",
    " RAISE EXCEPTION 'DEMO_COMMERCE_PRIVACY'; END IF;",
    "IF EXISTS(SELECT FROM unnest(ARRAY["+visible.map(s=>"'"+s+"'").join(",")+"]) n WHERE",
    " has_function_privilege('anon',n,'EXECUTE') OR has_function_privilege('service_role',n,'EXECUTE') OR has_function_privilege('authenticated',n,'EXECUTE') IS DISTINCT FROM "+allowCloneWorkflows+")",
    " THEN RAISE EXCEPTION 'DEMO_COMMERCE_EXECUTE'; END IF; END $$;",
    "NOTIFY pgrst, 'reload schema';",
    "COMMIT;",
  ].join("\n");
}

const commerceMigrations = [
  ["20261012093613_p6one_opportunity_update_contract.sql","071eacc6399700590f8202a595910731af445300c85adaa6cfef1cd9a52cfc2f",[[3,62],[64,71],[73,91],[93,105]]],
  ["20261012095833_p6one_ptf_guided_versions.sql","3b383c7cb01035ee3b0644b327a3260259750db6d220bf60601f8ba0beac5223",[[3,129],[131,150],[152,163]]],
  ["20261012141807_p6one_avv_canonical_continuity.sql","31fb852ee3274f74c77b4f102a27fb37da24e6a5f82851438efa3af21b66fefe",[[3,4],[19,125],[127,145],[147,148],[150,151],[153,173],[175,184],[186,197]]],
  ["20261013025522_p6one_ptf_client_acceptance_events.sql","8e533f231cb0fa36a31eb92f6b4e5a21b73226709c0ac3583cfc1e68ee13e675",[[4,109]]],
  ["20261013030502_p6one_order_ptf_acceptance_link.sql","3cb4a7cec17961d5ed708d9e69b00f26ccea08b797e1c42304722600b5f5979a",[[4,35]]],
  ["20261013040020_p6one_opportunity_governed_outcomes.sql","cfd8a65b5bed24853c66b10e07a134ab21df14727fa90832db38374f73beb106",[[4,91]]],
  ["20261013055903_p6one_gate2_internal_abandonment.sql","9d01a49b0d1b6475d012e0025b9f96c0f0155eba8dfc122441dc418b22ada448",[[3,26]]],
  ["20261013062046_p6one_conservative_gate_decisions.sql","1d262a4032ca33458ba37d2d4b3227a91899bc063b28e0bf2fb7205ccec9dc6e",[[5,301]]],
  ["20261013064513_p6one_ptf_generated_client_document.sql","6f03036c1c6be125e41d37190bf05ddf3660e2f98d7b36f1216ee4542968e1d7",[[3,150]]],
];
const v1Public=[
  "p6_avv_detail(uuid,uuid)","p6_avv_command(uuid,text,uuid,uuid,jsonb,text)",
  "p6_ptf_detail(uuid,uuid,integer)","p6_ptf_command(uuid,text,uuid,uuid,jsonb,text)",
  "p6_generated_document(uuid,uuid,uuid,text,uuid,text)",
].map(name=>"public."+name);
const v1Private=[
  "opportunity_page_history(uuid,uuid[])","opportunity_update(uuid,uuid,uuid,jsonb,text)",
  "attach_avv_objects(uuid,uuid,uuid)","avv_detail(uuid,uuid)","avv_command(uuid,text,uuid,uuid,jsonb,text)",
  "generated_document(uuid,uuid,uuid,text,uuid,text)",
].map(name=>"p6one_delivery."+name);

const projectSignatures = [
  "public.p6_project_record_detail(uuid,uuid)","public.p6_project_requirement_detail(uuid,uuid)",
  "p6one_delivery.governance_detail(uuid,uuid)","p6one_delivery.project_requirement_detail(uuid,uuid)",
];
export const commerceV1ScopedSignatures = [...visible,...v1Public.filter(s=>!s.startsWith("public.p6_generated_document(")),
  ...v1Private.filter(s=>!s.startsWith("p6one_delivery.generated_document(")),...projectSignatures];
const cloneWorkflowGrants = [
  "GRANT USAGE ON SCHEMA p6one_delivery TO authenticated;",
  "GRANT EXECUTE ON FUNCTION "+commerceV1ScopedSignatures.join(",")+" TO authenticated;",
  "CREATE POLICY demo_commerce_registry_read ON public.commercial_opportunities FOR SELECT TO authenticated",
  "USING ((SELECT auth.uid()) IS NOT NULL AND public.p6one_authorize(organization_id,'commerce','READ'));",
  "GRANT SELECT (id,organization_id,commercial_outcome,outcome_recorded_at,outcome_details) ON public.commercial_opportunities TO authenticated;",
];
export function commerceV1ScopedAccessSql() {
  return [
    "BEGIN;",
    "DO $$ BEGIN IF current_database()<>'p6one_demo360_v25' OR EXISTS(SELECT FROM public.organizations) OR EXISTS(SELECT FROM auth.users)",
    "OR to_regprocedure('public.p6_avv_detail(uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'DEMO_COMMERCE_V1_PRECONDITION'; END IF; END $$;",
    "SET LOCAL ROLE postgres;",
    ...cloneWorkflowGrants,
    "COMMIT;",
  ].join("\n");
}

function verifiedSource(url,expectedHash) {
  const bytes=readFileSync(url);
  if(createHash("sha256").update(bytes).digest("hex")!==expectedHash)throw Error("Source Commerce modifiée : "+url.pathname.split("/").at(-1));
  return bytes.toString("utf8").split(/\r?\n/);
}

export function commerceV1Sql({allowCloneWorkflows=false}={}) {
  const generated=verifiedSource(source,hash).slice(1009,1069).join("\n");
  const fragments=commerceMigrations.map(([file,sha,ranges])=>{
    const lines=verifiedSource(new URL("../supabase/migrations/"+file,import.meta.url),sha);
    const ddl=ranges.map(([from,to])=>lines.slice(from-1,to).join("\n")).join("\n");
    if(/^(GRANT\b|NOTIFY\b|(?:BEGIN|COMMIT|ROLLBACK);)/m.test(ddl))throw Error("Frontière de migration Commerce inattendue : "+file);
    return ddl;
  });
  const roles="PUBLIC, anon, authenticated, service_role";
  const publicFunctions=[...signatures.map(([name])=>"public."+name),...v1Public,"public.p6_import_validate(uuid,jsonb)"];
  return [
    "BEGIN;",
    "DO $$ BEGIN IF current_database()<>'p6one_demo360_v25' OR EXISTS(SELECT FROM public.organizations) OR EXISTS(SELECT FROM auth.users)",
    "OR to_regprocedure('public.p6_business_read(uuid,text,integer)') IS NULL OR to_regprocedure('public.p6_avv_detail(uuid,uuid)') IS NOT NULL",
    " THEN RAISE EXCEPTION 'DEMO_COMMERCE_V1_PRECONDITION'; END IF; END $$;",
    "GRANT CREATE ON SCHEMA public TO postgres;",
    "SET LOCAL ROLE postgres;",
    "SET LOCAL check_function_bodies=on;",
    generated,...fragments,
    "REVOKE ALL ON ALL TABLES IN SCHEMA p6one_delivery FROM "+roles+";",
    "REVOKE ALL ON ALL SEQUENCES IN SCHEMA p6one_delivery FROM "+roles+";",
    "REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_delivery FROM "+roles+";",
    "REVOKE ALL ON FUNCTION "+publicFunctions.join(",")+" FROM "+roles+";",
    ...(allowCloneWorkflows?cloneWorkflowGrants:[]),
    "RESET ROLE;",
    "REVOKE CREATE ON SCHEMA public FROM postgres;",
    "DO $$ BEGIN IF EXISTS(SELECT FROM pg_class c WHERE c.relnamespace='p6one_delivery'::regnamespace AND c.relkind IN ('r','p')",
    "AND (NOT c.relrowsecurity OR has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) THEN",
    " RAISE EXCEPTION 'DEMO_COMMERCE_V1_PRIVACY'; END IF; END $$;",
    "NOTIFY pgrst, 'reload schema';",
    "COMMIT;",
  ].join("\n");
}
