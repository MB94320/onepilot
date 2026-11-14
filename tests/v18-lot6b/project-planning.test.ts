import {test} from 'node:test';import assert from 'node:assert/strict';
import {calculatePlanningNetwork,canonicalDuration,type PlanningTask} from '../../src/lib/business/projectPlanning.ts';
const t=(id:string,days:number):PlanningTask=>({id,name:id,start_date:'2026-10-05',due_date:`2026-10-${String(4+days).padStart(2,'0')}`});
const link=(from:string,to:string,type='FS',lag=0)=>({predecessor_task_id:from,successor_task_id:to,dependency_type:type,lag_days:lag});
test('canonical inclusive working dates do not invent duration; milestones are zero',()=>{assert.equal(canonicalDuration({id:'a',start_date:'2026-10-02',due_date:'2026-10-05'}),2);assert.equal(canonicalDuration({id:'a',start_date:'2026-02-30',due_date:'2026-03-01'}),null);assert.equal(canonicalDuration({id:'a'}),null);assert.equal(canonicalDuration({id:'a',task_kind:'milestone',due_date:'2026-10-05'}),0);});
test('FS chain, parallel float and critical links are calculated, not persisted flags',()=>{const n=calculatePlanningNetwork([t('a',2),t('b',3),t('c',1)],[link('a','b'),link('a','c')]);assert.equal(n.error,null);assert.equal(n.projectDuration,5);assert.equal(n.nodes.find(n=>n.id==='c')!.float,2);assert.deepEqual(n.nodes.filter(n=>n.critical).map(n=>n.id),['a','b']);assert.deepEqual(n.links.map(l=>l.critical),[true,false]);});
test('FS lag, SS, FF and SF constraints respected in forward and backward pass',()=>{for(const [type,lag,expected]of [['FS',2,6],['SS',1,1],['FF',2,3],['SF',4,1]]as const){const n=calculatePlanningNetwork([t('a',4),t('b',3)],[link('a','b',type,lag)]);assert.equal(n.nodes[1].earliestStart,expected,type);for(const l of n.links)assert.ok(n.nodes.find(n=>n.id===l.to)!.latestStart>=n.nodes.find(n=>n.id===l.from)!.latestStart+l.weight);}});
test('cycles, dangling references, missing dates and invalid lags fail closed',()=>{for(const links of [[link('a','b'),link('b','a')],[link('x','b')],[link('a','b','INVALID')],[link('a','b','FS',0.5)]]){const n=calculatePlanningNetwork([t('a',1),t('b',1)],links);assert.ok(n.error);assert.equal(n.projectDuration,null);assert.deepEqual(n.nodes,[]);}assert.ok(calculatePlanningNetwork([{id:'a'}],[]).error);});
test('WBS summaries not double counted and their dependency requires refinement',()=>{const tasks=[t('group',5),{...t('a',2),parent_task_id:'group'},t('b',1)];const n=calculatePlanningNetwork(tasks,[link('a','b')]);assert.equal(n.projectDuration,3);assert.equal(n.excludedSummaries,1);assert.ok(calculatePlanningNetwork(tasks,[link('group','b')]).error);});

test('explicit and historical WBS summaries cannot dominate the path after filtering or archiving children',()=>{
 const activity=t('work',3);
 const summary={...t('package',20),task_kind:'summary'};
 const archived={...t('old',2),parent_task_id:'package',archived_at:'2026-10-20'};
 for(const scope of [[summary,activity],[summary,archived,activity],[t('package',20),archived,activity]]){
  const network=calculatePlanningNetwork(scope,[]);
  assert.equal(network.projectDuration,3);
  assert.equal(network.excludedSummaries,1);
  assert.deepEqual(network.nodes.map(node=>node.id),['work']);
 }
 const noActivity=calculatePlanningNetwork([summary],[]);
 assert.equal(noActivity.projectDuration,null);
 assert.equal(noActivity.excludedSummaries,1);
 assert.ok(noActivity.error);
 const mislinked=calculatePlanningNetwork([summary,activity],[link('package','work')]);
 assert.equal(mislinked.projectDuration,null);
 assert.match(mislinked.error??'',/lot résumé/);
});
