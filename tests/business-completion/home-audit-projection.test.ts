import {test} from 'node:test';import assert from 'node:assert/strict';
import {homeAuditTasks} from '../../src/lib/projects/homeAuditProjection.ts';
test('Home shows accessible active audits without inventing a green or due date',()=>{
 const tasks=homeAuditTasks([{id:'a',project_id:'p',audit_number:'AUD1',status:'in_progress',assessment:{unanswered:171}}],new Set(['p']),true,'/tenant');
 assert.equal(tasks.length,1);assert.match(tasks[0].description,/171/);assert.equal(tasks[0].href,'/tenant/qualite/audit?auditId=a');
 assert.equal('due'in tasks[0],false);
});
test('Home excludes other projects, closed audits and unreadable Quality',()=>{
 const audits=[{id:'a',project_id:'other'},{id:'b',project_id:'p',workflow_stage:'closed'},{id:'c',project_id:'p',status:'cancelled'}];
 assert.equal(homeAuditTasks(audits,new Set(['p']),true,'/t').length,0);assert.equal(homeAuditTasks([{id:'a',project_id:'p'}],new Set(['p']),false,'/t').length,0);
 assert.match(homeAuditTasks([{id:'a',project_id:'p'}],new Set(['p']),true,'/t')[0].description,/non encore calculé/);
});
