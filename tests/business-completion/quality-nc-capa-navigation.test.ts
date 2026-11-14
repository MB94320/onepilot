import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {qualityNcActionParent,qualityNcSelection,readQualityNcSelection,resolveQualityNc,resolveQualityNcAction} from '../../src/lib/projects/qualityNcNavigation.ts';
import {qualityNcCopy,qualityNcLabel} from '../../src/components/quality/qualityNcCopy.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const tenant='org-a';
const project='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const nc='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const actionId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const source={id:nc,organization_id:tenant,project_id:project};
const action={id:actionId,organization_id:tenant,project_id:project,source_entity_type:'nonconformity',source_entity_id:nc};

test('NC to CAPA restores the exact selection after F5 and both returns preserve the originating list and filters',()=>{
 const list=new URLSearchParams(`view=actions&projectId=${project}&q=atlas&status=open`);
 const defaults=qualityNcSelection();
 const href=mergeWorkspaceQuery(list,defaults,qualityNcSelection(source,actionId));
 const reloaded=new URLSearchParams(href);
 const selection=readQualityNcSelection(reloaded);
 assert.deepEqual(selection,{state:'ready',ncRecord:nc,ncProject:project,ncAction:actionId});
 assert.equal(resolveQualityNc({...qualityNcSelection(source,actionId)},[source],tenant),source);
 assert.equal(resolveQualityNcAction(actionId,source,[action]),action);
 const backToNc=new URLSearchParams(mergeWorkspaceQuery(reloaded,defaults,{ncAction:''}));
 assert.deepEqual(readQualityNcSelection(backToNc),{state:'ready',ncRecord:nc,ncProject:project,ncAction:''});
 assert.equal(mergeWorkspaceQuery(backToNc,defaults,defaults),list.toString());
 for(const unsafe of [`ncRecord=${nc}`,`ncAction=${actionId}`,`ncRecord=${nc}&ncProject=${project}&ncAction=${actionId}&ncAction=${actionId}`,`ncRecord=${nc}&ncRecord=${nc}&ncProject=${project}`,`ncRecord=${nc}&ncProject=${project}&ncAction=../id`]){
  assert.deepEqual(readQualityNcSelection(new URLSearchParams(unsafe)),{state:'invalid'});
 }
});

test('NC and CAPA resolution rejects stale, foreign, archived, mismatched and duplicate records',()=>{
 const selection=qualityNcSelection(source,actionId);
 for(const invalid of [[source,source],[{...source,organization_id:'org-b'}],[{...source,project_id:other}],[{...source,archived_at:'2026-01-01'}],[]])assert.equal(resolveQualityNc(selection,invalid,tenant),null);
 for(const invalid of [[action,action],[{...action,organization_id:'org-b'}],[{...action,project_id:other}],[{...action,source_entity_id:other}],[{...action,archived_at:'2026-01-01'}],[{...action,origin_type:'nonconformity',origin_id:other}],[]])assert.equal(resolveQualityNcAction(actionId,source,invalid),null);
 assert.equal(qualityNcActionParent({id:actionId,organization_id:tenant,project_id:project,origin_type:'nonconformity',origin_id:nc},[source]),source);
 assert.equal(qualityNcActionParent(action,[source,{...source,id:other}]),source);
});

test('the mounted NC route resolves only the filtered tenant register and the protected detail read',()=>{
 const read=(file:string)=>readFileSync(file,'utf8');
 assert.match(read('src/app/[orgId]/(protected)/qualite/non-conformite/page.tsx'),/mode="nonconformities"/);
 const page=read('src/components/platform/OperationalModulePage.tsx');
 assert.match(page,/resolveQualityNc\(ncSelection,filteredRows,query\.data\?\.organization\.id/);
 assert.match(page,/selectedNc&&ncSelection\.state==='ready'&&<CanonicalQualityContextForm[^>]*table="project_nonconformities"[^>]*selectedActionId=\{ncSelection\.ncAction\}/);
 assert.match(page,/qualityNcSelection\(source,action\.id\)/);
 assert.match(page,/ncRecordRequested&&!selectedNc&&<P6CoverageNotice/);
 const detail=read('src/components/quality/CanonicalQualityRecordForm.tsx');
 assert.match(detail,/resolveQualityNcAction\(requestedActionId,fresh,linkedActions\)/);
 assert.match(detail,/Back to the nonconformity/);
 assert.equal(qualityNcCopy(true).actions,'Linked CAPA');
 assert.equal(qualityNcCopy(false).actions,'CAPA liées');
 assert.equal(qualityNcLabel('action_status','closed',true),'Closed');
 assert.equal(qualityNcLabel('effectiveness','compliant',true),'Declared conformity, effectiveness unverified');
});
