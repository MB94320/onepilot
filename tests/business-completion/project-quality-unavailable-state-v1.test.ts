import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {qualityReadErrorCode,qualityReadUnavailableState} from '../../src/lib/projects/qualityReadState.ts';

test('the protected read keeps server failure codes without inventing access',()=>{
 assert.equal(qualityReadErrorCode(503,'QUALITY_PROJECT_PROJECTION_UNAVAILABLE'),'QUALITY_PROJECT_PROJECTION_UNAVAILABLE');
 assert.equal(qualityReadErrorCode(401,null),'QUALITY_AUTH_REQUIRED');
 assert.equal(qualityReadErrorCode(403,null),'QUALITY_READ_DENIED');
 assert.equal(qualityReadErrorCode(503,null),'QUALITY_HTTP_503');
});

test('projection and permission failures have explicit bilingual read-only recovery states',()=>{
 const fr=qualityReadUnavailableState('QUALITY_PROJECT_PROJECTION_UNAVAILABLE','FR');
 const en=qualityReadUnavailableState('QUALITY_PROJECT_PROJECTION_UNAVAILABLE','EN');
 assert.equal(fr.title,'Données Projet requises indisponibles');
 assert.equal(en.title,'Required Project data unavailable');
 assert.match(fr.description,/aucun résultat vide/);
 assert.match(en.description,/no empty result/);
 assert.match(qualityReadUnavailableState('QUALITY_READ_DENIED','FR').description,/droits actuels/);
});

test('the read drawer names consultation correctly and offers only retry or safe return',()=>{
 const form=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
 assert.match(form,/initialMode==='view'\?readCopy\.view/);
 assert.match(form,/retry:false/);
 assert.match(form,/loading=\{query\.isFetching\} onClick=\{\(\)=>void query\.refetch\(\)\}/);
 assert.match(form,/variant="ghost" onClick=\{onClose\}/);
 assert.match(form,/qualityReadErrorCode\(response\.status,value\?\.error\)/);
 assert.doesNotMatch(form,/initialMode==='view'[\s\S]{0,120}Modifier/);
});

test('the API still requires Quality READ and the governed Project projection before record reads',()=>{
 const route=readFileSync(new URL('../../src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts',import.meta.url),'utf8');
 assert.ok(route.indexOf("authorize('READ')")<route.indexOf("p6_project_record_detail"));
 assert.ok(route.indexOf('qualityProjectProjectionFailure')<route.indexOf("query('project_risks')"));
 assert.doesNotMatch(route,/projectionFailure[\s\S]{0,100}(?:ignore|fallback|continue)/i);
});
