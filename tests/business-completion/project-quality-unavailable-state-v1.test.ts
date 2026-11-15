import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {findQualitySavedRevision,qualityReadErrorCode,qualityReadUnavailableState,readQualitySavedRevision} from '../../src/lib/projects/qualityReadState.ts';

test('only the exact saved Quality revision closes the draft after a protected read',()=>{
 const id='c2900000-0000-4000-8000-000000000001',project='c2900000-0000-4000-8000-000000000002';
 const tenant='c2900000-0000-4000-8000-000000000003',other='c2900000-0000-4000-8000-000000000004';
 const previous='2026-11-13T12:00:00.123456Z',updatedAt='2026-11-13T12:00:00.123457Z';
 const body={ok:true,id,organizationId:tenant,projectId:project,updatedAt};
 const revision=readQualitySavedRevision(body,id,project,previous);
 assert.ok(revision);
 assert.equal(readQualitySavedRevision({...body,updatedAt:previous},id,project,previous),null);
 assert.equal(readQualitySavedRevision({...body,projectId:other},id,project,previous),null);
 assert.equal(readQualitySavedRevision({...body,updatedAt:undefined},id,project,previous),null);
 const row={id,project_id:project,organization_id:tenant,updated_at:updatedAt};
 assert.equal(findQualitySavedRevision(revision,[row]),row);
 assert.equal(findQualitySavedRevision(revision,[row,row]),null);
 assert.equal(findQualitySavedRevision(revision,[{...row,organization_id:other}]),null);
 assert.equal(findQualitySavedRevision(revision,[{...row,project_id:other}]),null);
 assert.equal(findQualitySavedRevision(revision,[{...row,updated_at:previous}]),null);
});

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
