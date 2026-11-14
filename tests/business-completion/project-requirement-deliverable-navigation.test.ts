import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {readProjectRequirementSelection,requirementDeliverableHref,requirementDeliveryOrigin,requirementDeliveryReturnHref,resolveProjectRequirement} from '../../src/lib/projects/projectRequirementNavigation.ts';

const org='asteria',tenant='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',project='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const record='cccccccc-cccc-4ccc-8ccc-cccccccccccc',requirementId='dddddddd-dddd-4ddd-8ddd-dddddddddddd',other='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const requirement={id:requirementId,deliverable_id:record};
const deliverable={id:record,project_id:project,organization_id:tenant};

test('exact requirement and linked deliverable restore after a reload with the original filtered Project or Quality view',()=>{
 for(const source of ['project','quality'] as const){
  const filters:Record<string,string>=source==='project'?{q:'Design',scopeStatus:'open',scopeFrom:'2026-10-01'}:{q:'Design',status:'open'};
  const query=new URLSearchParams({...filters,redirect:'https://outside.invalid',projectId:other});
  const href=requirementDeliverableHref(org,project,requirement,[deliverable],source,query);
  assert.ok(href);
  const url=new URL(href,'http://localhost');
  assert.equal(url.pathname,'/asteria/qualite/livrables');
  assert.equal(url.searchParams.get('recordId'),record);
  assert.equal(url.searchParams.get('projectId'),project);
  const origin=requirementDeliveryOrigin(tenant,deliverable,new URL(url.href).searchParams);
  const back=requirementDeliveryReturnHref(org,origin,[requirement]);
  assert.ok(back);
  const returned=new URL(back,'http://localhost');
  assert.equal(returned.pathname,source==='project'?'/asteria/projects/'+project:'/asteria/qualite');
  assert.equal(returned.searchParams.get('view'),source==='project'?'quality':'requirements');
  assert.equal(returned.searchParams.get('projectId'),source==='quality'?project:null);
  for(const [key,value] of Object.entries(filters))assert.equal(returned.searchParams.get(key),value);
  assert.equal(returned.searchParams.has('redirect'),false);
  const selection=readProjectRequirementSelection(returned.searchParams,project);
  assert.deepEqual(selection,{requested:true,id:requirementId});
  assert.equal(resolveProjectRequirement(selection.id,[requirement]),requirement);
  assert.equal(readProjectRequirementSelection(returned.searchParams,other).id,null);
 }
});

test('a forged origin, substituted record and removed visibility never produce an intermodule shortcut',()=>{
 assert.equal(requirementDeliverableHref(org,project,requirement,[],'quality',new URLSearchParams()),null);
 assert.equal(requirementDeliverableHref(org,project,requirement,[deliverable,deliverable],'quality',new URLSearchParams()),null);
 const href=requirementDeliverableHref(org,project,requirement,[deliverable],'quality',new URLSearchParams())!;
 const search=new URL(href,'http://localhost').searchParams;
 const origin=requirementDeliveryOrigin(tenant,deliverable,search);
 for(const cases of [[],[requirement,requirement],[{...requirement,deliverable_id:other}],[{...requirement,archived_at:'2026-11-10'}]]){
  assert.equal(requirementDeliveryReturnHref(org,origin,cases),null);
 }
 assert.equal(requirementDeliveryOrigin('other-tenant',deliverable,search),null);
 for(const key of ['sourceRequirement','sourceRequirementView','recordId','projectId']){
  const ambiguous=new URLSearchParams(search);
  ambiguous.append(key,ambiguous.get(key)!);
  assert.equal(requirementDeliveryOrigin(tenant,deliverable,ambiguous),null);
 }
 const foreign=new URLSearchParams(search);
 foreign.set('sourceRequirementView','https://outside.invalid');
 assert.equal(requirementDeliveryOrigin(tenant,deliverable,foreign),null);
});

test('mounted readers use fresh authorized entity data and a scoped source link',()=>{
 const panel=readFileSync('src/components/projects/ProjectRequirementsPanel.tsx','utf8');
 const detail=readFileSync('src/components/quality/QualityDeliverableContext.tsx','utf8');
 assert.match(panel,/readProjectRequirementSelection\(search,projectId,initialSelection\)/);
 assert.match(panel,/query\.isSuccess&&query\.isFetchedAfterMount\?resolveProjectRequirement/);
 assert.match(panel,/tenant\.allowedModules\.includes\('projects'\)&&tenant\.allowedModules\.includes\('quality'\)/);
 assert.match(panel,/Open linked deliverable/);
 assert.match(detail,/canReturnToProject&&query\.isFetchedAfterMount&&!query\.isFetching&&!query\.error&&query\.data\?\.record/);
 assert.match(detail,/enabled:Boolean\(requirementOrigin\),refetchOnMount:'always',retry:false/);
 assert.match(detail,/requirement\.isFetchedAfterMount&&!requirement\.isFetching&&!requirement\.error/);
 assert.match(detail,/Back to the source requirement/);
});
