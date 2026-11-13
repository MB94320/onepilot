import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const sourceHashes = [
  ["20261013211148_p6one_action_governed_project_sources.sql", "f258d6595a6972964294afc1ac4cf2c3d85cd173d5ed74bed79ac2c279f2cf40"],
  ["20261013222310_p6one_closeout_critical_approval_and_scoped_delivery_sources.sql", "6f2af5a38343b934b155fbd9017afe961bee9695d912be4b4a36f82e864bae95"],
  ["20261014164708_p6one_quality_target_audit_engine.sql", "389e0379aac6bce40bf470bc4db7a56ec565327867a71da83e70a0a514814902"],
  ["20261014170742_p6one_audit_engine_reassessment_semantics.sql", "6a9cb1187537a412bce1fe02195836714ed20bae36433ec32f8593204e79de22"],
  ["20261014171004_p6one_audit_engine_reference_guard.sql", "d89818919bf29aefd096cbda92b1a91ff9fddce1d7e4d4f88f0990238a886836"],
  ["20261014171611_p6one_audit_snapshot_initial_state.sql", "77ef493ad921534ff75aa81933febcb2067aaf51e71343266653866945fb14ac"],
  ["20261014172228_p6one_audit_link_integrity.sql", "573f9c994019e730203cd637db41e90dc8c3a198ded6ae55193ce391b627577f"],
  ["20261014172604_p6one_audit_catalog_write_guard.sql", "54f19637921a86a14bcf207cd96174063ed4141cadfcc9352e16cebc189d8da8"],
  ["20261014172840_p6one_audit_source_refresh_integrity.sql", "1bdeeb8bbca3ca0b2d7c5d59a324a85278d3b7ea77d779fcb525da2482f93fda"],
  ["20261015101500_p6one_audit_question_theme_validation.sql", "53e1f0b8cd80a52ba6924ba8ec44db0bd6c681106a5424f6f0043be92edb2133"],
  ["20261015103500_p6one_audit_action_review_invalidation.sql", "e20915a6bb6807c079957636e1354ff9fa5fe08b95e7221a5445241a138b0020"],
  ["20261015111000_p6one_audit_nc_action_continuity.sql", "3e4df32d28b87a9b86f5d76058e8d67f5ab2252b719847f001784eb2ba6fcc27"],
  ["20261015114000_p6one_audit_scope_metadata.sql", "f154eff061a70d707a3b84f4d959cd13895d92475d763367fbbb709ec18a66e2"],
  ["20261015120252_p6one_audit_raci_versioned_capture.sql", "3fa4be2ad29b1e869a2445779ce25ef04e17a3b0586a73ec24d950ea28c1675a"],
  ["20261015121500_p6one_audit_legacy_nc_action_refresh.sql", "27da3bf86f927344b299f9bcffe50ee70aa5c6f27ec87f3c6d10247a6a76fb7a"],
  ["20261015130000_p6one_audit_legacy_reference_capture.sql", "1ba5dd919fb1f50b7fbc84c4c2ee2776108c7592077cca082d4aa31be0acf561"],
  ["20261015132000_p6one_audit_signed_reference_required.sql", "7463b40c898fd4bf4ed1f583bf0a84428edb6edcff109b0ff049b9c634730ec5"],
  ["20261015175448_p6one_audit_signed_result_snapshot.sql", "35edffa86002f1ac174b49797eab3fa3bbb0cc16ad58da465ba3bc7abc677d40"],
  ["20261016150000_p6one_audit_legacy_metadata_preservation.sql", "ba726330708e3a6538e6ea754a642c5469e23c848e8aaf37cb02a0c91405504d"],
];

function migrationBody([name, hash]) {
  const bytes = readFileSync(new URL("../supabase/migrations/" + name, import.meta.url));
  if (createHash("sha256").update(bytes).digest("hex") !== hash) throw Error("Empreinte Audit modifiée : " + name);
  const text = bytes.toString("utf8").replaceAll("\r\n", "\n").trim();
  const start = text.search(/^BEGIN;$/m);
  if (start < 0 || !text.endsWith("\nCOMMIT;") || /^GRANT\b/m.test(text)) throw Error("Périmètre Audit modifié : " + name);
  return text.slice(start + "BEGIN;\n".length, -"\nCOMMIT;".length)
    .replaceAll(/^(?:SET LOCAL ROLE postgres;|RESET ROLE;|NOTIFY pgrst, 'reload schema';)\n?/gm, "");
}

export const auditEngineProbe = "to_regprocedure('p6one_delivery.audit_record_guard()')";

const auditTriggers = [
  ["project_actions", "p6_quality_project_action_source"],
  ["project_actions", "p6_audit_action_state_refresh"],
  ["project_actions", "p6_audit_action_review_invalidate"],
  ["project_actions", "p6_audit_action_history_guard"],
  ["project_audits", "p6_audit_record_guard"],
  ["project_audits", "audit_p6_audits"],
  ["project_audits", "p6_audit_snapshot_initial_refresh"],
  ["project_audits", "p6_audit_raci_capture_guard"],
  ["project_audit_responses", "p6_audit_response_guard"],
  ["project_audit_responses", "audit_p6_audit_responses"],
  ["project_audit_responses", "p6_audit_theme_review_invalidate"],
  ["project_audit_questions", "p6_audit_question_version_guard"],
  ["project_audit_questions", "p6_audit_question_insert_guard"],
  ["project_audit_themes", "p6_audit_theme_version_guard"],
  ["project_audit_themes", "p6_audit_theme_insert_guard"],
  ["project_nonconformities", "p6_audit_nc_state_refresh"],
];

export const auditEngineCheck = [
  "DO $demo_audit_check$ BEGIN",
  " IF " + auditEngineProbe + " IS NULL THEN RETURN; END IF;",
  " IF EXISTS (SELECT FROM (VALUES " + auditTriggers.map(([table, trigger])=> "('" + table + "','" + trigger + "')").join(",") + ") expected(relation_name,trigger_name)",
  "   WHERE NOT EXISTS (SELECT FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid",
  "     WHERE c.relnamespace='public'::regnamespace AND c.relname=expected.relation_name",
  "       AND t.tgname=expected.trigger_name AND t.tgenabled='O' AND NOT t.tgisinternal))",
  "  OR position('AUDIT_RESULT_IMMUTABLE' IN pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure))=0",
  "  OR position('AUDIT_LEGACY_RESULT_IMMUTABLE' IN pg_get_functiondef('p6one_delivery.audit_record_guard()'::regprocedure))=0",
  "  OR position('AUDIT_HISTORY_DELETE_DENIED' IN pg_get_functiondef('p6one_delivery.audit_response_guard()'::regprocedure))=0",
  "  OR position('AUDIT_WRITE_DENIED' IN pg_get_functiondef('public.refresh_project_audit_score(uuid)'::regprocedure))=0",
  "  OR (SELECT prosecdef FROM pg_proc WHERE oid='p6one_delivery.audit_assessment(uuid)'::regprocedure)",
  " THEN RAISE EXCEPTION 'Contrat des gardes Audit incomplet'; END IF;",
  "END $demo_audit_check$;",
].join("\n");

const ledgerProbe = [
  "DO $demo_audit_probe$ BEGIN",
  " BEGIN",
  "  INSERT INTO public.canonical_audit_events(id,action_key,target_type,result) OVERRIDING SYSTEM VALUE VALUES (-1,'demo_immutability_probe','audit','success');",
  "  BEGIN",
  "   UPDATE public.canonical_audit_events SET result='failure' WHERE id=-1;",
  "   RAISE EXCEPTION 'Le journal Audit a accepté UPDATE';",
  "  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM <> 'P6ONE_AUDIT_IMMUTABLE' THEN RAISE; END IF;",
  "  END;",
  "  BEGIN",
  "   DELETE FROM public.canonical_audit_events WHERE id=-1;",
  "   RAISE EXCEPTION 'Le journal Audit a accepté DELETE';",
  "  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM <> 'P6ONE_AUDIT_IMMUTABLE' THEN RAISE; END IF;",
  "  END;",
  "  RAISE SQLSTATE 'P6001';",
  " EXCEPTION WHEN SQLSTATE 'P6001' THEN NULL; END;",
  " IF EXISTS (SELECT FROM public.canonical_audit_events WHERE id=-1) THEN RAISE EXCEPTION 'Sonde Audit persistante'; END IF;",
  "END $demo_audit_probe$;",
].join("\n");

export function buildDemoAuditEngine() {
  return [
    "SET LOCAL check_function_bodies=on;",
    "DO $demo_audit_scope$ BEGIN",
    " IF current_database()<>'p6one_demo360_v25' OR " + auditEngineProbe + " IS NOT NULL",
    "  OR to_regprocedure('p6one_commercial.feature_entitled(uuid,text)') IS NULL",
    "  OR to_regprocedure('public.p6_project_requirement_detail(uuid,uuid)') IS NULL",
    "  OR EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM public.organizations)",
    "  OR EXISTS (SELECT FROM public.project_audits) OR EXISTS (SELECT FROM public.project_actions)",
    " THEN RAISE EXCEPTION 'Préconditions du moteur Audit manquantes'; END IF;",
    "END $demo_audit_scope$;",
    ...sourceHashes.map(migrationBody),
    "REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role;",
    "REVOKE ALL ON FUNCTION public.refresh_project_audit_score(uuid) FROM PUBLIC, anon, authenticated, service_role;",
    auditEngineCheck,
    ledgerProbe,
  ].join("\n");
}
