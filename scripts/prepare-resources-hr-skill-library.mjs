import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {sql,target,project} from './resources-hr-runtime.mjs';
import {fixtures,quote,login} from './resources-hr-fixtures.mjs';

// Reuse the existing product referential verbatim. Never execute this migration's
// demonstration DML, Project updates, RLS changes or user/identity mutations.
assert.equal(target,'p6one_resources_hr_20261022');
assert.equal(sql('SELECT current_database()'),target);
const fixture=fixtures();
assert.equal(sql(`SELECT slug FROM public.organizations WHERE id=${quote(fixture.tenantA)}::uuid`),'qa-rh-a');
const source='supabase/migrations/202607060029_project_pmo_v7_skill_referential.sql';
const text=readFileSync(new URL('../'+source,import.meta.url),'utf8');
const start=text.indexOf('create temporary table onepilot_skill_seed ('),end=text.indexOf('insert into public.hr_skill_catalog (',start);
assert.ok(start>0&&end>start);
const seed=text.slice(start,end);
assert.equal((seed.match(/\('CHA\d{3}-/g)??[]).length,829);
const org=quote(fixture.tenantA)+'::uuid';
const result=JSON.parse(sql(`BEGIN;
${seed}
DO $guard$ BEGIN
 IF EXISTS(SELECT 1 FROM public.hr_skill_catalog c JOIN public.hr_skills l ON l.organization_id=c.organization_id AND l.code=c.code WHERE c.organization_id=${org} AND c.id<>l.id)
 THEN RAISE EXCEPTION 'RH_SKILL_IDENTITY_AMBIGUOUS'; END IF;
END $guard$;
INSERT INTO public.hr_skill_catalog(id,organization_id,code,name,family,category,description,criticality,is_active,level_expectations,chapter_code,subchapter_code,level_evidence,source_version)
SELECT coalesce(existing.id,legacy.id,gen_random_uuid()),${org},s.skill_code,s.skill_name,s.chapter_name,s.subchapter_name,s.description,
 CASE WHEN s.chapter_name IN('Certifs & Habilitations','Qualité & HSE','IT & Cyber') THEN 'important' ELSE 'standard' END,
 true,s.level_expectations,s.chapter_code,s.subchapter_code,
 jsonb_build_object('0','Aucune expérience ou connaissance déclarée.','1','Formation initiale, exercice simple ou réalisation accompagnée.','2','Livrables courants conformes après revue et mise en pratique répétée.','3','Livrables acceptés sans supervision rapprochée et situations courantes maîtrisées.','4','Deux preuves minimum : cas complexe, standard amélioré, tutorat ou gain mesurable.'),
 'bibliotheque_competences_v2_niveaux_0_4'
FROM onepilot_skill_seed s
LEFT JOIN public.hr_skill_catalog existing ON existing.organization_id=${org} AND existing.code=s.skill_code
LEFT JOIN public.hr_skills legacy ON legacy.organization_id=${org} AND legacy.code=s.skill_code
WHERE existing.id IS NULL;
INSERT INTO public.hr_skills(id,organization_id,code,name,description,skill_type,is_active)
SELECT c.id,c.organization_id,c.code,c.name,'Compétence synchronisée depuis le référentiel unique RH / Projets.',
 CASE WHEN c.family IN('IT & Cyber','Logiciel & Data','Mécanique','Électronique') THEN 'technical' WHEN c.family='Certifs & Habilitations' THEN 'certification' WHEN c.family='Transverse' AND c.category='Langues' THEN 'language' WHEN c.family IN('Projet & PMO','Qualité & HSE') THEN 'methodology' WHEN c.family='RH' THEN 'management' ELSE 'functional' END,true
FROM public.hr_skill_catalog c
WHERE c.organization_id=${org} AND c.source_version='bibliotheque_competences_v2_niveaux_0_4'
AND NOT EXISTS(SELECT 1 FROM public.hr_skills l WHERE l.id=c.id);
SELECT json_build_object('skills',count(*),'chapters',count(DISTINCT c.chapter_code),'subchapters',count(DISTINCT c.subchapter_code),'shared_ids',count(l.id)) FROM public.hr_skill_catalog c LEFT JOIN public.hr_skills l ON l.id=c.id AND l.organization_id=c.organization_id WHERE c.organization_id=${org} AND c.source_version='bibliotheque_competences_v2_niveaux_0_4';
COMMIT;`).split('\n').find(line=>line.startsWith('{')));
assert.equal(result.skills,829);assert.equal(result.shared_ids,829);
assert.ok(result.chapters>1&&result.subchapters>result.chapters);
const writer=await login('writer');
const read=await writer.client.from('hr_skill_catalog').select('id',{count:'exact',head:true}).eq('organization_id',fixture.tenantA).eq('source_version','bibliotheque_competences_v2_niveaux_0_4');
assert.equal(read.error,null);assert.equal(read.count,829);
const proof={target,status:'CANONICAL_LIBRARY_READY',source,sourceHash:createHash('sha256').update(text).digest('hex'),...result,normalAuthRead:true,assessmentCreated:false,projectDataChanged:false,identityChanged:false};
writeFileSync(join(project,'skill-library-proof.json'),JSON.stringify(proof,null,2));
console.log(JSON.stringify(proof));
