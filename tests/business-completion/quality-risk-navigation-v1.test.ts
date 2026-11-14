import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {qualityRiskId,qualityRiskSelection,resolveQualityRisk} from '../../src/lib/projects/qualityRiskNavigation.ts';
import {qualityLinkedActions} from '../../src/lib/business/qualityRecords.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const riskId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const projectId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const actionId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const risk={id:riskId,project_id:projectId,organization_id:'tenant-a'};
const action={id:actionId,project_id:projectId,organization_id:'tenant-a',source_entity_id:riskId,source_entity_type:'risk'};

test('the risk and action cursors survive F5 and closing returns first to the risk, then its scoped register',()=>{
 const defaults={riskRecord:'',riskAction:''};
 const register=new URLSearchParams(`view=pilotage&projectId=${projectId}&q=atlas&status=open`);
 const record=new URLSearchParams(mergeWorkspaceQuery(register,defaults,qualityRiskSelection(riskId)));
 const selected=new URLSearchParams(mergeWorkspaceQuery(record,defaults,{riskAction:actionId}));
 assert.deepEqual(readWorkspaceQuery(selected,defaults),{riskRecord:riskId,riskAction:actionId});
 assert.equal(mergeWorkspaceQuery(selected,defaults,{riskAction:''}),record.toString());
 assert.equal(mergeWorkspaceQuery(record,defaults,qualityRiskSelection(null)),register.toString());
 assert.equal(qualityRiskId('forged-id'),null);
});

test('lookup is bounded by the visible risk and its actual linked actions in the same project and tenant',()=>{
 assert.equal(resolveQualityRisk(riskId,[risk]),risk);
 assert.equal(resolveQualityRisk(riskId,[]),null);
 assert.equal(resolveQualityRisk(riskId,[{...risk,archived_at:'2026-10-01'}]),null);
 assert.equal(resolveQualityRisk(riskId,[{...risk,project_id:null}]),null);
 assert.deepEqual(qualityLinkedActions(risk,'risk',[action,{...action,project_id:'other-project'},{...action,organization_id:'tenant-b'},{...action,source_entity_id:'other-risk'},{...action,archived_at:'2026-10-01'}]),[action]);
});

test('the live risk route uses filtered records and resolves the action through the protected detail read',()=>{
 const route=readFileSync(new URL('../../src/app/[orgId]/(protected)/qualite/risques/page.tsx',import.meta.url),'utf8');
 const workspace=readFileSync(new URL('../../src/components/platform/OperationalModulePage.tsx',import.meta.url),'utf8');
 const canonical=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
 assert.match(route,/mode="risks"/);
 assert.match(workspace,/resolveQualityRisk\(context\.riskRecord,filteredRows\)/);
 assert.match(workspace,/selectedRisk&&<CanonicalQualityContextForm[^>]*initialMode="view"[^>]*table="project_risks"[^>]*selectedActionId=\{context\.riskAction\}/);
 assert.match(workspace,/riskRecordRequested&&!selectedRisk&&<P6EmptyState title=\{english\?'Risk unavailable'/);
 assert.match(canonical,/qualityLinkedActions\(linkedParent,[^\n]+query\.data\?\.actions/);
 assert.match(canonical,/initialMode=\{activeAction.id\?'view':'edit'\}/);
 assert.match(canonical,/Linked action unavailable/);
});
