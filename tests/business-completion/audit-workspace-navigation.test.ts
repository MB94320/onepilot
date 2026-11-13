import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readAuditScope,auditScopeChange,auditWorkspaceQuery,clearAuditScope,auditRecordHref,auditProjectHref,auditActionsHref,auditNonconformitiesHref,auditEvidenceRegisterHref,auditEvidenceReturnHref} from '../../src/lib/projects/auditWorkspaceNavigation.ts';
test('Audit scope survives view/cursor changes and complete URL reconstruction',()=>{
 let query=new URLSearchParams('pageView=register&auditId=a1&themeId=t1&questionId=q1&projectId=p1');
 for(const [key,value] of Object.entries({status:'in_progress',type:'project',auditor:'QA',from:'2026-10-01',to:'2026-10-31',conformity:'incomplete',version:'V1',theme:'Exigences',search:'contrôle'}))query=new URLSearchParams(auditWorkspaceQuery(query,auditScopeChange(key as keyof ReturnType<typeof readAuditScope>,value)));
 const before=readAuditScope(query),after=new URLSearchParams(auditWorkspaceQuery(query,{pageView:'audit',view:'theme'}));
 assert.deepEqual(readAuditScope(after),before);assert.equal(before.project,'p1');
 assert.equal(after.get('auditId'),'a1');assert.equal(after.get('questionId'),'q1');
 const reset=new URLSearchParams(auditWorkspaceQuery(after,clearAuditScope()));
 assert.ok(Object.values(readAuditScope(reset)).every(value=>value===''));
 assert.equal(reset.get('auditId'),'a1');assert.equal(reset.get('view'),'theme');
});
test('switching audit resets its cursor; selecting a theme clears a stale question',()=>{
 const query=new URLSearchParams('auditId=a1&view=full&themeId=t1&questionId=q1&scopeSearch=QA');
 const switched=new URLSearchParams(auditWorkspaceQuery(query,{auditId:'a2'}));
 for(const key of ['view','themeId','questionId'])assert.equal(switched.get(key),null);
 assert.equal(switched.get('scopeSearch'),'QA');
 const theme=new URLSearchParams(auditWorkspaceQuery(query,{themeId:'t2',view:'theme'}));
 assert.equal(theme.get('questionId'),null);assert.equal(theme.get('themeId'),'t2');
 const closed=new URLSearchParams(auditWorkspaceQuery(query,{themeId:'t1',questionId:''}));
 assert.equal(closed.get('questionId'),null);
});
test('return to register keeps its filters and clears the audit cursor before opening another row',()=>{
 const detail=new URLSearchParams('pageView=audit&auditId=a1&view=theme&themeId=t1&questionId=q1&projectId=p1&scopeSearch=QA&tableFilter=kept');
 const register=new URLSearchParams(auditWorkspaceQuery(detail,{pageView:'register',auditId:'a1'}));
 assert.equal(register.get('pageView'),'register');
 assert.deepEqual(readAuditScope(register),readAuditScope(detail));
 assert.equal(register.get('tableFilter'),'kept');
 for(const key of ['auditId','view','themeId','questionId'])assert.equal(register.get(key),null);
 const reopened=new URLSearchParams(auditWorkspaceQuery(register,{pageView:'audit',auditId:'a1'}));
 assert.equal(reopened.get('auditId'),'a1');
 assert.equal(reopened.get('questionId'),null);
});
test('Project and Audit links stay tenant-scoped and keep the exact clicked theme',()=>{
 const theme=new URL(auditRecordHref('org / one','audit&A','theme?B'),'http://localhost');
 assert.equal(theme.pathname,'/org%20%2F%20one/qualite/audit');
 assert.deepEqual(Object.fromEntries(theme.searchParams),{auditId:'audit&A',view:'theme',themeId:'theme?B'});
 assert.equal(auditRecordHref('nova','audit-1'),'/nova/qualite/audit?auditId=audit-1');
 assert.equal(auditProjectHref('nova','project/id'),'/nova/projects/project%2Fid/quality');
 const scoped=new URL(auditRecordHref('nova','audit-1','theme-1',undefined,'project-1'),'http://localhost');
 assert.deepEqual(Object.fromEntries(scoped.searchParams),{auditId:'audit-1',projectId:'project-1',view:'theme',themeId:'theme-1'});
});
test('Audit follow-up links keep tenant, project and exact source question context',()=>{
 const question=new URL(auditRecordHref('org / one','audit&A',undefined,'question?1'),'http://localhost');
 assert.equal(question.pathname,'/org%20%2F%20one/qualite/audit');
 assert.deepEqual(Object.fromEntries(question.searchParams),{auditId:'audit&A',questionId:'question?1'});
 const actions=new URL(auditActionsHref('org / one','project&A'),'http://localhost');
 assert.equal(actions.pathname,'/org%20%2F%20one/qualite/actions');
 assert.deepEqual(Object.fromEntries(actions.searchParams),{projectId:'project&A'});
 const ncs=new URL(auditNonconformitiesHref('org / one','project&A'),'http://localhost');
 assert.equal(ncs.pathname,'/org%20%2F%20one/qualite/non-conformite');
 assert.deepEqual(Object.fromEntries(ncs.searchParams),{projectId:'project&A',view:'pilotage'});
 const evidence=new URL(auditEvidenceRegisterHref('org / one'),'http://localhost');
 assert.equal(evidence.pathname,'/org%20%2F%20one/qualite/documents');
 assert.deepEqual(Object.fromEntries(evidence.searchParams),{view:'register'});
 assert.equal(evidence.searchParams.has('auditId'),false);
 assert.equal(evidence.searchParams.has('folder'),false);
});
test('Audit → evidence → Audit survives reload and preserves the authorized audit cursor',()=>{
 const auditId='03f579f7-7552-43da-89d7-cb9f02382298',projectId='28b02325-b080-4fe4-acd6-1bfb53dcd19c';
 const search=new URLSearchParams({
  pageView:'audit',auditId:'stale-audit',projectId:'stale-project',
  view:'theme',themeId:'avv',questionId:'avv-07',scopeSearch:'Contrôle & sécurité',
  'table.audit-register.filters':'{"number":{"text":"AUD-017"}}',
  folder:'must-not-apply',ged_document:'must-not-apply',
 });
 const outgoing=new URL(auditEvidenceRegisterHref('nexa',{auditId,projectId,search}),'http://localhost');
 assert.equal(outgoing.pathname,'/nexa/qualite/documents');
 assert.deepEqual([...outgoing.searchParams.keys()],['view','auditContext']);
 const returnHref=auditEvidenceReturnHref('nexa',new URL(outgoing.href).searchParams.get('auditContext'));
 assert.ok(returnHref);
 const back=new URL(returnHref,'http://localhost');
 assert.equal(back.pathname,'/nexa/qualite/audit');
 assert.deepEqual(Object.fromEntries(back.searchParams),{
  auditId,projectId,pageView:'audit',view:'theme',themeId:'avv',questionId:'avv-07',
  scopeSearch:'Contrôle & sécurité','table.audit-register.filters':'{"number":{"text":"AUD-017"}}',
 });
});
test('Evidence return reconstructs a local same-tenant route and rejects an invalid or oversized context',()=>{
 const auditId='03f579f7-7552-43da-89d7-cb9f02382298',projectId='28b02325-b080-4fe4-acd6-1bfb53dcd19c';
 const query=new URLSearchParams({auditId,projectId,orgId:'other',pageView:'register',returnTo:'https://other.example',ged_document:'private'});
 const returnHref=auditEvidenceReturnHref('org / one',query.toString());
 assert.ok(returnHref);
 const back=new URL(returnHref,'http://localhost');
 assert.equal(back.pathname,'/org%20%2F%20one/qualite/audit');
 assert.deepEqual(Object.fromEntries(back.searchParams),{auditId,projectId,pageView:'audit'});
 assert.equal(auditEvidenceReturnHref('nexa','auditId=unknown&projectId=unknown'),null);
 assert.equal(auditEvidenceReturnHref('nexa',query.toString()+'&scopeSearch='+'x'.repeat(6000)),null);
 const fromLargeScope=new URL(auditEvidenceRegisterHref('nexa',{auditId,projectId,search:new URLSearchParams({scopeSearch:'x'.repeat(6000),scopeStatus:'open'})}),'http://localhost');
 assert.ok(auditEvidenceReturnHref('nexa',fromLargeScope.searchParams.get('auditContext'))?.includes('scopeStatus=open'));
});
test('visible navigation binds to authorized project records and keeps historical scores out of theme metrics',()=>{
 const project=readFileSync('src/components/projects/ProjectAuditArrow.tsx','utf8');
 const workspace=readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8');
 const panel=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 assert.match(project,/active\.id===orgId\|\|active\.slug===orgId/);
 assert.match(project,/audit\?\.id===latest\.id&&audit\.project_id===latest\.project_id&&allowedModules\.includes\('quality'\)/);
 assert.match(project,/if\(theme\)router\.push\(auditRecordHref\(orgId,String\(latest\.id\),theme\.id,undefined,String\(latest\.project_id\)\)\)/);
 assert.match(project,/scores = Object\.fromEntries\(model\.themes\.map\(row=>\[row\.arrowKey,row\.metrics\.score\]\)\)/);
 assert.match(workspace,/href=\{registerHref\}[^>]*><ArrowLeft/);
 assert.match(workspace,/tenantActive=Boolean\(activeTenant&&query\.data&&activeTenant\.id===query\.data\.organizationId\)/);
 assert.match(workspace,/canOpenProjects=tenantActive&&allowedModules\.includes\('projects'\)/);
 assert.match(workspace,/selected&&canOpenProjects&&<Link href=\{auditProjectHref\(orgId,selected\.projectId\)\}/);
 assert.match(workspace,/selected&&canOpenQuality&&<Link href=\{auditNonconformitiesHref\(orgId,selected\.projectId\)\}/);
 assert.match(workspace,/selected&&canOpenQuality&&<Link href=\{auditActionsHref\(orgId,selected\.projectId\)\}/);
 assert.match(workspace,/evidenceHref=selected&&canOpenQuality\s*\?auditEvidenceRegisterHref\(orgId,\{auditId:selected\.id,projectId:selected\.projectId,search\}\)/);
 assert.match(workspace,/evidenceHref&&<Link href=\{evidenceHref\}/);
 assert.match(workspace,/Procédures & preuves Qualité/);
 assert.match(workspace,/key:'historicalScore'[^\n]*value:a=>a\.historicalScore/);
 assert.match(panel,/if\(!snapshot&&!model\.questions\.length&&historicalResult\)return historicalResult;/);
 assert.match(panel,/\{historicalResult\}/);
});
test('Audit evidence navigation targets the real Quality register and keeps exact GED records capability-gated',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/qualite/documents/page.tsx','utf8');
 const documents=readFileSync('src/components/quality/QualityDocumentsWorkspace.tsx','utf8');
 assert.match(route,/QualityDocumentsWorkspace/);
 assert.match(documents,/view=quality/);
 assert.match(documents,/canReadGed=Boolean\(active&&\(active\.id===orgId\|\|active\.slug===orgId\)&&allowedModules\.includes\('documents'\)\)/);
 assert.match(documents,/canReadGed&&<Link[^>]*ged_document=/);
 assert.match(documents,/canReturnToAudit=Boolean\(active&&\(active\.id===orgId\|\|active\.slug===orgId\)&&allowedModules\.includes\('quality'\)\)/);
 assert.match(documents,/canReturnToAudit\?auditEvidenceReturnHref\(orgId,scope\.auditContext\):null/);
 assert.match(documents,/actions=\{auditReturnAction\}/);
 assert.match(documents,/footer=\{<div[^>]*>\{auditReturnAction\}/);
 assert.doesNotMatch(documents,/auditId|auditFolder/);
});
