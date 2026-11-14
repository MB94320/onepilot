import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pulseAuditRead,pulseAuditReadFailure,pulseAuditSource} from '../../src/lib/business/assistantAuditSource.ts';
import {assistantSelection} from '../../src/lib/business/assistantTopics.ts';
import {ambiguousPulseParameters,pulseWorkspaceDefaults} from '../../src/lib/business/assistantPreparationContext.ts';

const organizationId='11111111-1111-4111-8111-111111111111';
const projectId='22222222-2222-4222-8222-222222222222';
const id=(index:number)=>'33333333-3333-4333-8333-'+String(index).padStart(12,'0');
const project={id:projectId,code:'AST-PROJ',name:'Atlas',canWrite:true};
const audit=(index:number)=>({id:id(index),projectId,number:'AUD-'+index,title:'Revue',date:'2026-11-14',result_snapshot:'not projected'});
const organization='asteria-industries';
const source=(audits:unknown[],projects:unknown[]=[project],tenant=organizationId)=>
 pulseAuditSource({organizationId:tenant,projects,audits},organizationId,organization);

test('Audit reading is opt-in for the correct tenant, intent and module',()=>{
 const modules=['documents','quality'];
 const intent=assistantSelection('quality','quality-audit',organization,modules).intent;
 assert.equal(pulseAuditRead(true,modules,intent?.read,'open'),true);
 assert.equal(pulseAuditRead(false,modules,intent?.read,'open'),false);
 assert.equal(pulseAuditRead(true,['documents'],intent?.read,'open'),false);
 assert.equal(pulseAuditRead(true,modules,'review','open'),false);
 assert.equal(pulseAuditRead(true,modules,intent?.read,''),false);
 assert.equal(pulseWorkspaceDefaults.assistant_audit_read,'');
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams('assistant_audit_read=open&assistant_audit_read=closed')),['assistant_audit_read']);
});

test('the audit preview uses exact authorized projects and does not expose snapshots or write capability',()=>{
 const response=source(Array.from({length:8},(_,index)=>audit(index+1)));
 assert.ok(response);
 assert.equal(response.count,8);
 assert.equal(response.entries.length,6);
 assert.deepEqual(response.entries[0],{
  id:id(1),number:'AUD-1',title:'Revue',projectCode:'AST-PROJ',projectName:'Atlas',date:'2026-11-14',
  href:`/asteria-industries/qualite/audit?auditId=${id(1)}&projectId=${projectId}`,
 });
 assert.deepEqual(source([]),{count:0,entries:[]});
 assert.equal(source([{...audit(1),date:'2026-02-30'}])?.entries[0].date,null);
});

test('foreign, duplicated and unscoped records fail closed before any link is constructed',()=>{
 assert.equal(source([audit(1)],[project],'nexa'),null);
 assert.equal(source([audit(1)],[]),null);
 assert.equal(source([audit(1),audit(1)]),null);
 assert.equal(source([audit(1)],[project,project]),null);
 assert.equal(source([{...audit(1),id:'../../private'}]),null);
 assert.equal(pulseAuditReadFailure(401),'AUDIT_AUTH');
 assert.equal(pulseAuditReadFailure(403),'AUDIT_FORBIDDEN');
 assert.equal(pulseAuditReadFailure(503),'AUDIT_UNAVAILABLE');
});

test('the mounted intent uses the same no-store authorized Audit GET, with localized no-data and refusal states',()=>{
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 const route=readFileSync('src/app/api/organizations/[orgId]/quality/audits/route.ts','utf8');
 assert.match(page,/queryKey:\['assistant-audit-source',tenant\?\.id\],enabled:auditOpen/);
 assert.match(page,/quality\/audits\?view=registry',\{\s*cache:'no-store',credentials:'same-origin',signal/);
 assert.match(page,/pulseAuditSource\(await response\.json\(\),tenant\?\.id\?\?'',orgId\)/);
 assert.match(page,/audit\.isSuccess&&!audit\.isFetching&&!audit\.isPlaceholderData/);
 assert.match(page,/formatP6Date\(entry\.date,\{locale\}\)/);
 assert.match(route,/p_module_key:'quality',p_permission_key:'READ'/);
 assert.match(route,/p_feature:'quality\.capa',p_permission:'READ'/);
 assert.match(route,/p6_project_record_detail/);
 for(const label of ['Lire les audits autorisés','Read authorized audits','Aucun audit accessible','No accessible audit','Le registre des audits est indisponible','The audit register is unavailable']){
  assert.ok(page.includes(label),label);
 }
});
