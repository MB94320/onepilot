import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const migration=readFileSync('supabase/migrations/20261019163540_p6one_wbs_task_dependency_transaction.sql','utf8').replace(/\r\n/g,'\n');
const source=(name:string)=>readFileSync('docs/p6one-v18/candidates/project-wbs-dependency-cycle-'+name+'.sql','utf8').replace(/\r\n/g,'\n');
const body=(sql:string)=>sql.slice(sql.indexOf('BEGIN;'));

test('unapplied WBS candidate changes only the guarded dependency validation inside the existing transaction',()=>{
 const candidate=body(source('candidate'));
 const declaration='\n new_predecessors uuid[];';
 const start=candidate.indexOf('\n\n  SELECT array_agg(requested.id) INTO new_predecessors');
 const stop=candidate.indexOf('\n END IF;\n SELECT string_agg',start);
 assert.ok(start>0&&stop>start);
 const guard=candidate.slice(start,stop);
 assert.equal(candidate.replace(declaration,'').replace(guard,''),migration);
 assert.ok(candidate.indexOf('FOR UPDATE;')<start);
 assert.ok(candidate.indexOf('WBS_DEPENDENCY_CONFLICT')<start);
 assert.ok(candidate.indexOf('PROJECT_DEPENDENCY_SCOPE_MISMATCH')<start);
 assert.ok(candidate.indexOf("'WBS_DEPENDENCY_CYCLE'")<candidate.indexOf('UPDATE public.project_tasks'));
 assert.match(guard,/d\.organization_id=p_tenant AND d\.project_id=v_project\s+AND d\.successor_task_id=p_target AND d\.predecessor_task_id=requested\.id/);
 assert.match(guard,/WITH RECURSIVE downstream\(task_id\) AS \(\s+SELECT p_target\s+UNION\s+SELECT d\.successor_task_id/);
 assert.match(guard,/ON d\.predecessor_task_id=reached\.task_id\s+WHERE d\.organization_id=p_tenant AND d\.project_id=v_project/);
 assert.match(guard,/WHERE task_id=ANY\(new_predecessors\)/);
 assert.match(guard,/'WBS_DEPENDENCY_CYCLE' USING ERRCODE='23514'/);
});

test('rollback restores the exact existing INVOKER and all of its delegated operations',()=>{
 assert.equal(body(source('rollback')),migration);
 assert.match(migration,/SECURITY INVOKER SET search_path=pg_catalog/);
 assert.match(migration,/RETURN p6one_delivery\.governance_command/);
 assert.match(migration,/public\.p6one_authorize\(p_tenant,'projects','WRITE','project',v_project\)/);
});
