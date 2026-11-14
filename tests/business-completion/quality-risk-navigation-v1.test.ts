import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {qualityRiskId,qualityRiskSelection,resolveQualityRisk,qualityRiskActions,resolveQualityRiskAction,qualityRiskRegisterActions,readQualityRiskActions} from '../../src/lib/projects/qualityRiskNavigation.ts';
import {qualityLinkedActions} from '../../src/lib/business/qualityRecords.ts';
import ts from 'typescript';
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

test('the mounted risk cursor rejects repeated and orphan selections without changing the register scope',()=>{
 const path=new URL('../../src/components/platform/OperationalModulePage.tsx',import.meta.url);
 const workspace=readFileSync(path,'utf8');
 const ast=ts.createSourceFile('OperationalModulePage.tsx',workspace,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const cursor=ast.statements.find(item=>ts.isFunctionDeclaration(item)&&item.name?.text==='readRiskRegisterCursor');
 assert.ok(cursor);
 const javascript=ts.transpileModule(cursor.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const readCursor=new Function('qualityRiskId',javascript+'\nreturn readRiskRegisterCursor;')(qualityRiskId) as
  (search:URLSearchParams)=>{requested:boolean;record:string|null;action:string};
 const scope=new URLSearchParams(`view=pilotage&projectId=${projectId}&q=Atlas&status=open`);
 assert.deepEqual(readCursor(scope),{requested:false,record:null,action:''});
 const normal=new URLSearchParams(scope);
 normal.set('riskRecord',riskId.toUpperCase());
 assert.deepEqual(readCursor(normal),{requested:true,record:riskId,action:''});
 normal.set('riskAction',actionId);
 assert.deepEqual(readCursor(normal),{requested:true,record:riskId,action:actionId});
 for(const [key,value] of [['riskRecord',riskId],['riskRecord',projectId],['riskAction',actionId],['riskAction','invalid']]){
  const duplicate=new URLSearchParams(normal);
  duplicate.append(key,value);
  assert.deepEqual(readCursor(duplicate),{requested:true,record:null,action:''});
  assert.equal(mergeWorkspaceQuery(duplicate,qualityRiskSelection(null),qualityRiskSelection(null)),scope.toString());
 }
 for(const invalid of [`riskAction=${actionId}`,`riskRecord=${riskId}&riskAction=`,'riskRecord=invalid']){
  assert.deepEqual(readCursor(new URLSearchParams(invalid)),{requested:true,record:null,action:''});
 }
});

test('the live risk route uses filtered records and resolves the action through the protected detail read',()=>{
 const route=readFileSync(new URL('../../src/app/[orgId]/(protected)/qualite/risques/page.tsx',import.meta.url),'utf8');
 const workspace=readFileSync(new URL('../../src/components/platform/OperationalModulePage.tsx',import.meta.url),'utf8');
 const canonical=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
 assert.match(route,/mode="risks"/);
 assert.match(workspace,/resolveQualityRisk\(riskCursor\.record,filteredRows\)/);
 assert.match(workspace,/selectedRisk&&<CanonicalQualityContextForm[^>]*initialMode="view"[^>]*table="project_risks"[^>]*selectedActionId=\{riskCursor\.action\}/);
 assert.match(workspace,/riskRecordRequested&&!selectedRisk&&<P6EmptyState title=\{english\?'Risk unavailable'/);
 assert.match(canonical,/table==='project_risks'\s*\?qualityRiskActions\(linkedParent,query\.data\?\.actions/);
 assert.match(canonical,/initialMode=\{activeAction.id\?'view':'edit'\}/);
 assert.match(canonical,/Linked action unavailable/);
});

test('the risk actions view retains only the unique canonical parent links and keeps its filter cursor after F5',()=>{
 const otherRisk='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 const unrelated={...risk,id:otherRisk};
 const filtered=qualityRiskRegisterActions([risk,unrelated],[action]);
 assert.deepEqual(filtered,[{id:actionId,action,risk}]);
 for(const invalid of [
  {...action,origin_type:'risk',origin_id:otherRisk},
  {...action,project_id:otherRisk},
  {...action,organization_id:'tenant-b'},
  {...action,archived_at:'2026-11-01'},
  {...action,source_entity_id:otherRisk},
 ]){
  assert.deepEqual(qualityRiskRegisterActions([risk],[invalid]),[]);
 }
 assert.deepEqual(qualityRiskRegisterActions([risk,risk],[action]),[]);
 assert.deepEqual(qualityRiskRegisterActions([risk],[action,action]),[]);
 assert.equal(qualityRiskRegisterActions([risk],[{...action,source_entity_type:'',origin_type:'risk',origin_id:riskId}]).length,1);
 const defaults=qualityRiskSelection(null);
 const register=new URLSearchParams(`view=actions&projectId=${projectId}&q=atlas&status=open`);
 const opened=new URLSearchParams(mergeWorkspaceQuery(register,defaults,{...qualityRiskSelection(filtered[0].risk.id),riskAction:filtered[0].id}));
 assert.deepEqual(readWorkspaceQuery(new URLSearchParams(opened.toString()),defaults),{riskRecord:riskId,riskAction:actionId});
 const closedAction=mergeWorkspaceQuery(opened,defaults,{riskAction:''});
 assert.equal(new URLSearchParams(closedAction).get('riskRecord'),riskId);
 assert.equal(mergeWorkspaceQuery(new URLSearchParams(closedAction),defaults,defaults),register.toString());
 const page=readFileSync('src/components/platform/OperationalModulePage.tsx','utf8');
 assert.match(page,/riskRecordRequested=mode==='risks'&&\['pilotage','actions'\].includes\(tab\)&&riskCursor.requested/);
 assert.match(page,/riskLinks=mode==='risks'\?qualityRiskRegisterActions\(filteredRows,query.data.actions\)/);
 assert.match(page,/scopedActions:AnyRow\[\]=mode==='risks'\?riskLinks.map\(link=>link.action\)/);
 assert.match(page,/updateContext\(\{view:'actions',\.\.\.qualityRiskSelection\(selection.risk.id\),riskAction:selection.id\}\)/);
});

test('an unreadable actions source is not a verified empty risk action register',async()=>{
 assert.deepEqual(await readQualityRiskActions(async()=>[]),{actions:[],available:true});
 assert.deepEqual(await readQualityRiskActions(async()=>[action]),{actions:[action],available:true});
 assert.deepEqual(await readQualityRiskActions(async()=>{throw Error('source unavailable');}),{actions:[],available:false});
 const page=readFileSync('src/components/platform/OperationalModulePage.tsx','utf8');
 const summary=page.split('\n').find(line=>line.includes('Actions du périmètre en retard'));
 assert.ok(summary);
 const marker=',value:';
 const value=summary.slice(summary.indexOf(marker)+marker.length,summary.lastIndexOf('},'));
 const compiled=ts.transpileModule('function actionCount(){return '+value+';}',{}).outputText;
 const render=new Function('mode','query','deliveryCopy','english','scopedActions','qualityActionIsOpen','qualityActionDueDate',compiled+'; return actionCount();');
 const count=(available:boolean,english:boolean,actions:unknown[])=>render('risks',{data:{actionsAvailable:available}},null,english,actions,
  (row:{status:string})=>row.status==='open',(row:{due:string})=>row.due);
 assert.equal(count(false,false,[]),'Indisponible');
 assert.equal(count(false,true,[]),'Unavailable');
 assert.equal(count(true,true,[]),0);
 assert.equal(count(true,true,[{status:'open',due:'2000-01-01'},{status:'closed',due:'2000-01-01'}]),1);
 assert.match(page,/mode==='risks'&&tab==='actions'&&!query.data.actionsAvailable&&<P6CoverageNotice/);
 assert.match(page,/mode==='risks'&&tab==='actions'&&query.data.actionsAvailable&&<P6DataTable/);
});

test('the action list and drawer reject the same ambiguous ID even if its other occurrence fails provenance',()=>{
 const other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 for(const duplicate of [
  action,{...action,id:actionId.toUpperCase()}, {...action,source_entity_id:other},
  {...action,project_id:other}, {...action,organization_id:'tenant-b'}, {...action,archived_at:'2026-11-01'},
 ]){
  assert.deepEqual(qualityRiskRegisterActions([risk],[action,duplicate]),[]);
  assert.deepEqual(qualityRiskActions(risk,[action,duplicate]),[]);
  assert.equal(resolveQualityRiskAction(actionId,risk,[action,duplicate]),null);
 }
});

test('the risk action register uses localized labels, governed states and dates without changing other modes',()=>{
 const page=readFileSync('src/components/platform/OperationalModulePage.tsx','utf8');
 assert.match(page,/contextKey="quality-risk-actions" label=\{riskActionsCopy.title\}/);
 assert.match(page,/emptyTitle=\{riskActionsCopy.empty\}/);
 assert.match(page,/Linked risk actions/);
 assert.match(page,/Actions liées aux risques/);
 assert.match(page,/qualityNcLabel\('action_status',a.status,english\)/);
 assert.match(page,/qualityNcLabel\('action_priority',a.priority,english\)/);
 assert.match(page,/formatP6Date\(a.replanned_due_date\?\?a.due_date,\{locale:english\?'en':'fr'/);
 assert.match(page,/mode!=='nonconformities'&&mode!=='risks'&&tab==='actions'/);
});
