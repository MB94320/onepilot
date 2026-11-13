import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {taskDependencyPatch,validTaskDependencies} from '../../src/lib/projects/taskDependencies.ts';
const one='11111111-1111-4111-8111-111111111111',two='22222222-2222-4222-8222-222222222222',task='33333333-3333-4333-8333-333333333333';
const link={id:'44444444-4444-4444-8444-444444444444',predecessor_task_id:one,dependency_type:'SS',lag_days:3,is_critical:true};
test('unchanged predecessors do not produce a relation mutation; edits preserve unedited metadata',()=>{
 assert.deepEqual(taskDependencyPatch([link],[one]),{});
 assert.deepEqual(taskDependencyPatch([link],[one],{[one]:{lag_days:3}}),{});
 assert.deepEqual(taskDependencyPatch([link],[one],{[one]:{lag_days:-2}}),{dependencies:[{predecessor_task_id:one,lag_days:-2}],expectedDependencies:[link]});
 assert.deepEqual(taskDependencyPatch([link],[one,two]).dependencies,[one,two]);
 assert.deepEqual(taskDependencyPatch([link],[]).dependencies,[]);
});
test('relation contract rejects self/duplicates and tenant or identity injection',()=>{
 assert.ok(validTaskDependencies([one,{predecessor_task_id:two,dependency_type:'FS',lag_days:-2,is_critical:false}],task));
 for(const value of [[task],[one,one],[{predecessor_task_id:one,id:'replace'}],[{predecessor_task_id:one,organization_id:'injected'}],[{predecessor_task_id:one,dependency_type:'invalid'}],[{predecessor_task_id:one,lag_days:1.5}]])assert.equal(validTaskDependencies(value,task),false);
});
test('task modify uses one RPC; no delete-all/reinsert REST chain or new database authority',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
 assert.match(route,/p_operation:'wbs_task_save'/);assert.doesNotMatch(route,/\.delete\(\)|predecessorIds/);
 const sql=readFileSync('supabase/migrations/20261019163540_p6one_wbs_task_dependency_transaction.sql','utf8');
 assert.match(sql,/CREATE OR REPLACE FUNCTION public.p6_project_record_command/);
 assert.match(sql,/SECURITY INVOKER/);assert.match(sql,/public.p6one_authorize\(p_tenant,'projects','WRITE','project',v_project\)/);
 assert.match(sql,/RETURN p6one_delivery.governance_command/);
 assert.doesNotMatch(sql,/\b(?:GRANT|REVOKE|POLICY|SECURITY DEFINER)\b\s+(?:EXECUTE|ALL|ON|TO)/);
 assert.match(sql,/WBS_VERSION_CONFLICT/);assert.match(sql,/WBS_DEPENDENCY_CONFLICT/);
});
