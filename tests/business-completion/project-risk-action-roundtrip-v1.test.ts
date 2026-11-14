import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {projectDetailQuery,projectQualityDetailSelection,readProjectDetailContext} from '../../src/lib/projects/projectDetailNavigation.ts';
import {qualityActionRiskSource,qualityRiskActions,resolveQualityRiskAction} from '../../src/lib/projects/qualityRiskNavigation.ts';

const projectId='11111111-1111-4111-8111-111111111111';
const riskId='22222222-2222-4222-8222-222222222222';
const actionId='33333333-3333-4333-8333-333333333333';
const otherId='44444444-4444-4444-8444-444444444444';
const risk={id:riskId,project_id:projectId,organization_id:'tenant'};
const action={id:actionId,project_id:projectId,organization_id:'tenant',source_entity_type:'risk',source_entity_id:riskId};

test('a Project risk opens its exact action after F5 and dismisses it without losing the risk or filters',()=>{
 const register=new URLSearchParams('view=quality&q=Vendor&scopeStatus=open&riskExposure=residual&riskCell=2-3');
 const direct=new URLSearchParams(projectDetailQuery(register,{qualityTable:'project_risks',qualityRecord:riskId,qualityAction:actionId}));
 const context=readProjectDetailContext(direct);
 assert.equal(projectQualityDetailSelection(context,[],[risk]).row,risk);
 assert.equal(resolveQualityRiskAction(context.qualityAction,risk,[action]),action);
 assert.equal(projectQualityDetailSelection(context,[],[]).row,null);
 const back=new URLSearchParams(projectDetailQuery(direct,{qualityAction:''}));
 assert.equal(readProjectDetailContext(back).qualityRecord,riskId);
 assert.equal(back.get('q'),'Vendor');
 assert.equal(back.get('scopeStatus'),'open');
 assert.equal(back.get('riskCell'),'2-3');
 assert.equal(back.has('qualityAction'),false);
});

test('only an unambiguous canonical relationship is selected in the same tenant and project',()=>{
 const legacy={id:otherId,project_id:projectId,organization_id:'tenant',origin_type:'risk',origin_id:riskId};
 const conflict={...action,origin_type:'risk',origin_id:otherId};
 const wrongProject={...action,project_id:otherId};
 const wrongTenant={...action,organization_id:'other'};
 const archived={...action,archived_at:'2026-11-01'};
 assert.deepEqual(qualityRiskActions(risk,[action,legacy]),[action,legacy]);
 for(const invalid of [conflict,wrongProject,wrongTenant,archived]){
  assert.deepEqual(qualityRiskActions(risk,[invalid]),[]);
  assert.equal(resolveQualityRiskAction(actionId,risk,[invalid]),null);
  assert.deepEqual(qualityRiskActions(risk,[action,legacy,invalid]),[legacy]);
  assert.equal(resolveQualityRiskAction(actionId,risk,[action,invalid]),null);
 }
 assert.equal(resolveQualityRiskAction(actionId,risk,[action,{...action}]),null);
 assert.equal(resolveQualityRiskAction(otherId,risk,[legacy]),legacy);
 assert.equal(resolveQualityRiskAction(actionId,{...risk,archived_at:'2026-11-01'},[action]),null);
});

test('the standalone action opens its same governed risk source, including a legacy origin',()=>{
 const risks=[risk,{...risk,id:otherId}];
 const legacy={id:actionId,project_id:projectId,organization_id:'tenant',origin_type:'risk',origin_id:riskId};
 const matches={...action,origin_type:'risk',origin_id:riskId};
 for(const row of [action,legacy,matches,{...legacy,source_entity_type:'audit',source_entity_id:otherId}]){
  assert.equal(qualityActionRiskSource(row,projectId,risks),risk);
  assert.equal(resolveQualityRiskAction(actionId,risk,[row]),row);
 }
 const conflict={...action,origin_type:'risk',origin_id:otherId};
 for(const row of [conflict,{...action,origin_type:'risk',origin_id:null},{...action,organization_id:'other'},{...action,project_id:otherId},{...action,archived_at:'2026-11-01'}]){
  assert.equal(qualityActionRiskSource(row,projectId,risks),null);
 }
 assert.equal(qualityActionRiskSource(action,otherId,risks),null);
 assert.equal(qualityActionRiskSource(action,projectId,[risk,{...risk}]),null);
 assert.equal(qualityActionRiskSource(action,projectId,[{...risk,organization_id:'other'}]),null);
 assert.equal(qualityActionRiskSource(action,projectId,[{...risk,archived_at:'2026-11-01'}]),null);
 assert.equal(qualityActionRiskSource(action,projectId,[]),null);
 const source=readFileSync('src/components/quality/QualityRecordSourceLinks.tsx','utf8');
 assert.match(source,/actionHasRiskSource\?qualityActionRiskSource\(row,projectId,risks\)/);
 assert.match(source,/riskSource&&<P6Button onClick=\{\(\)=>onRecord\('project_risks',riskSource\)\}/);
 assert.match(source,/The source could not be confirmed in the current scope/);
});

test('active Project and Quality consumers open the scoped action and expose a single risk return',()=>{
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const form=readFileSync('src/components/quality/CanonicalQualityRecordForm.tsx','utf8');
 const detail=readFileSync('src/components/quality/QualityRecordDetail.tsx','utf8');
 assert.ok(project.includes("const linked=qualityRiskActions(row,data.actions)"));
 assert.ok(project.includes("event.stopPropagation();replaceContext({view:'quality',qualityTable:'project_risks',qualityRecord:String(row.id),qualityAction:String(action.id)})"));
 assert.ok(form.includes("resolveQualityRiskAction(requestedActionId,fresh,linkedActions)"));
 assert.ok(form.includes("!(isRisk&&(activeAction||selectedActionId))&&<QualityRecordDetail"));
 assert.ok(form.includes("source?.type==='risk'&&sourceTable==='project_risks'&&sourceRow.id===source.id)onClose()"));
 assert.ok(form.includes("Back to the risk"));
 assert.ok(detail.includes("footer={backLabel&&<P6Button variant=\"secondary\" onClick={onClose}"));
});
