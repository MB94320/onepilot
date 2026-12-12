import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const historical = read('supabase/migrations/202607060029_project_pmo_v7_skill_referential.sql');
const integrity = read('supabase/migrations/20261024130000_p6one_resources_hr_skill_catalog_integrity.sql');
const sourceVersion = 'bibliotheque_competences_v2_niveaux_0_4';
const expectedIntegrity = 'b153fe06a9176cd4783d67473b9af0a9';
const mode = process.argv[2];
const target = {
 'fixture': {slug:'qa-rh-b'},
 'demo-nexa': {slug:'nexa-conseil'},
}[mode];
assert.ok(target, 'Specify fixture or demo-nexa');
const begin = historical.indexOf('create temporary table onepilot_skill_seed (');
const end = historical.indexOf('insert into public.hr_skill_catalog (', begin);
assert.ok(begin >= 0 && end > begin, 'Historical catalogue source was moved');
const seed = historical.slice(begin, end);
const original = integrity.match(/CREATE OR REPLACE FUNCTION public\.p6one_hr_skill_catalog_integrity\(\)[\s\S]+?END \$\$;/)?.[0];
assert.ok(original, 'Catalogue integrity function missing');
const body = original.split('$$')[1];
assert.equal(createHash('md5').update(body).digest('hex'), expectedIntegrity);
const classificationCheck = 'AND (s.id<>NEW.id OR TG_OP=\'UPDATE\')) THEN RAISE EXCEPTION \'RH_SKILL_CATALOG_CLASSIFICATION_INVALID\';';
assert.ok(original.includes(classificationCheck));
const replacement = classificationCheck.replace(' THEN RAISE EXCEPTION', `
  AND NOT (
    TG_OP='INSERT' AND current_user='postgres' AND auth.uid() IS NULL
    AND NEW.organization_id=(SELECT id FROM pg_temp.sirh_library_target) AND NEW.source_version='${sourceVersion}'
    AND EXISTS (
      SELECT 1 FROM pg_temp.onepilot_skill_seed seed
      WHERE seed.skill_code=NEW.code AND seed.skill_name=NEW.name
        AND seed.chapter_code=NEW.chapter_code AND seed.chapter_name=NEW.family
        AND seed.subchapter_code=NEW.subchapter_code AND seed.subchapter_name=NEW.category
        AND seed.level_expectations=NEW.level_expectations
    )
  ) THEN RAISE EXCEPTION`);
const bootstrap = original.replace(classificationCheck, replacement);

console.log(`BEGIN;
SET LOCAL lock_timeout='4s';
CREATE TEMP TABLE sirh_library_target ON COMMIT DROP AS
 SELECT id FROM public.organizations WHERE slug='${target.slug}' ${mode==='fixture'?"AND current_database()='p6one_resources_hr_20261022'":"AND id::text LIKE 'd3600000-0000-4000-8002-%'"};
LOCK TABLE public.hr_skill_catalog, public.hr_skills IN SHARE ROW EXCLUSIVE MODE;
DO $preflight$
BEGIN
 IF current_user <> 'postgres' OR auth.uid() IS NOT NULL
 OR md5((SELECT prosrc FROM pg_proc WHERE oid='public.p6one_hr_skill_catalog_integrity()'::regprocedure)) <> '${expectedIntegrity}'
 OR (SELECT count(*) FROM pg_temp.sirh_library_target) <> 1
 OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.hr_skill_catalog'::regclass
  AND tgenabled IN ('O','A') AND (tgtype & 4)=4
  AND tgfoid='public.p6one_hr_skill_catalog_integrity()'::regprocedure)
 OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.hr_skill_catalog'::regclass
  AND tgenabled IN ('O','A') AND (tgtype & 4)=4
  AND tgfoid='public.p6one_hr_skill_catalog_audit_compat()'::regprocedure)
 THEN RAISE EXCEPTION 'RH_LIBRARY_PRECONDITION_CHANGED'; END IF;
END
$preflight$;
CREATE TEMP TABLE sirh_library_boundary ON COMMIT DROP AS
 SELECT md5(pg_get_functiondef('public.p6one_hr_skill_catalog_integrity()'::regprocedure)) AS original_md5;
${seed}
DO $seed_check$
BEGIN
 IF (SELECT row(count(*),count(DISTINCT skill_code),count(DISTINCT chapter_code),count(DISTINCT subchapter_code))
     FROM pg_temp.onepilot_skill_seed) <> row(829::bigint,829::bigint,16::bigint,69::bigint)
 THEN RAISE EXCEPTION 'RH_LIBRARY_SOURCE_CHANGED'; END IF;
END
$seed_check$;

${bootstrap}

INSERT INTO public.hr_skill_catalog (
 id,organization_id,code,name,family,category,description,criticality,
 is_active,level_expectations,chapter_code,subchapter_code,level_evidence,source_version
)
SELECT coalesce(legacy.id,gen_random_uuid()),(SELECT id FROM pg_temp.sirh_library_target),seed.skill_code,seed.skill_name,
 seed.chapter_name,seed.subchapter_name,seed.description,
 CASE WHEN seed.chapter_name IN ('Certifs & Habilitations','Qualité & HSE','IT & Cyber') THEN 'important' ELSE 'standard' END,
 true,seed.level_expectations,seed.chapter_code,seed.subchapter_code,
 jsonb_build_object(
   '0','Aucune expérience ou connaissance déclarée.',
   '1','Formation initiale, exercice simple ou réalisation accompagnée.',
   '2','Livrables courants conformes après revue et mise en pratique répétée.',
   '3','Livrables acceptés sans supervision rapprochée et situations courantes maîtrisées.',
   '4','Deux preuves minimum : cas complexe, standard amélioré, tutorat ou gain mesurable.'
 ),'${sourceVersion}'
FROM pg_temp.onepilot_skill_seed seed
LEFT JOIN public.hr_skills legacy ON legacy.organization_id=(SELECT id FROM pg_temp.sirh_library_target) AND legacy.code=seed.skill_code
WHERE NOT EXISTS (
 SELECT 1 FROM public.hr_skill_catalog existing
 WHERE existing.organization_id=(SELECT id FROM pg_temp.sirh_library_target) AND existing.code=seed.skill_code
)
ORDER BY seed.skill_code;

${original}

DO $postflight$
BEGIN
 IF md5(pg_get_functiondef('public.p6one_hr_skill_catalog_integrity()'::regprocedure)) IS DISTINCT FROM
    (SELECT original_md5 FROM pg_temp.sirh_library_boundary)
 OR EXISTS (
  SELECT 1 FROM pg_temp.onepilot_skill_seed seed
  LEFT JOIN public.hr_skill_catalog c ON c.organization_id=(SELECT id FROM pg_temp.sirh_library_target) AND c.code=seed.skill_code
  LEFT JOIN public.hr_skills l ON l.organization_id=c.organization_id AND l.id=c.id AND l.code=c.code
  WHERE c.id IS NULL OR l.id IS NULL
     OR c.chapter_code IS DISTINCT FROM seed.chapter_code OR c.subchapter_code IS DISTINCT FROM seed.subchapter_code
     OR c.family IS DISTINCT FROM seed.chapter_name OR c.category IS DISTINCT FROM seed.subchapter_name
 ) THEN RAISE EXCEPTION 'RH_LIBRARY_VERIFICATION_FAILED'; END IF;
END
$postflight$;
${mode==='fixture'?'ROLLBACK;':'COMMIT;'}
`);
