import {test} from 'node:test';import assert from 'node:assert/strict';
import {homeMilestoneHref,homeOperationalDeadlines,homeQualityAlertHref} from '../../src/lib/projects/homeOperationalDeadlines.ts';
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

test('Home ranks exact authorized deadlines and excludes archived, won and invalid sources',()=>{
 const opportunity='10000000-0000-4000-8000-000000000001';
 const project='20000000-0000-4000-8000-000000000001';
 const other='20000000-0000-4000-8000-000000000002';
 const result=homeOperationalDeadlines('nexa',[
  {module:'commerce',data:{rows:[
   {id:opportunity,title:'Current sale',status:'ACTIVE',stage:'proposal',close_date:'2026-11-10'},
   {id:other,title:'Won',status:'ACTIVE',outcome:'won',close_date:'2026-11-01'},
   {id:other,title:'Archived',status:'ACTIVE',archived_at:'2026-11-01',close_date:'2026-11-01'},
   {id:other,title:'Invalid date',status:'ACTIVE',close_date:'2026-02-30'},
   {id:other,title:'Wrong date column',status:'ACTIVE',end_date:'2026-11-08'},
  ]}},
  {module:'projects',data:{rows:[
   {id:project,title:'Current project',status:'active',end_date:'2026-11-14'},
   {id:other,title:'Done',status:'completed',end_date:'2026-11-07'},
  ]}},
 ],'2026-11-14');
 assert.deepEqual(result.overdue.map(row=>row.href),['/nexa/commerce/workflow?opportunityId='+opportunity]);
 assert.deepEqual(result.upcoming.map(row=>row.href),['/nexa/projects/'+project]);
 assert.equal(homeMilestoneHref('nexa',project,other),'/nexa/projects/timeline?projectId='+project+'&recordId='+other);
 assert.equal(homeMilestoneHref('nexa',project,'foreign'),null);
});

test('Home Quality alert destinations stay within their source project and require canonical identifiers',()=>{
 const projectId='20000000-0000-4000-8000-000000000001';
 const recordId='20000000-0000-4000-8000-000000000002';
 assert.equal(homeQualityAlertHref('nexa',{kind:'risk',projectId,recordId}),'/nexa/qualite/risques?view=pilotage&projectId='+projectId+'&riskRecord='+recordId);
 assert.equal(homeQualityAlertHref('nexa',{kind:'action',projectId,recordId}),'/nexa/projects/'+projectId+'?view=quality&qualityTable=project_actions&qualityRecord='+recordId);
 assert.equal(homeQualityAlertHref('nexa',{kind:'deliverable',projectId,recordId}),'/nexa/qualite/livrables?view=pilotage&projectId='+projectId+'&recordId='+recordId);
 assert.equal(homeQualityAlertHref('nexa',{kind:'risk',projectId,recordId:'unexpected'}),null);
});
