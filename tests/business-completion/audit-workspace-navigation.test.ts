import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readAuditScope,auditScopeChange,auditWorkspaceQuery,clearAuditScope,auditRecordHref,auditProjectHref,auditActionsHref,auditNonconformitiesHref,auditEvidenceRegisterHref,auditEvidenceReturnHref,auditRegisterHref,auditReturnProjectId,auditUnavailableRegistryDetail,projectAuditRegisterHref,projectAuditResponseHref} from '../../src/lib/projects/auditWorkspaceNavigation.ts';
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

test('Project origin survives register, active scope changes and the evidence round trip',()=>{
 const sourceProject='03f579f7-7552-43da-89d7-cb9f02382298',otherProject='28b02325-b080-4fe4-acd6-1bfb53dcd19c',auditId='03f579f7-7552-43da-89d7-cb9f02382299';
 const fromProject=new URL(auditRecordHref('orion',auditId,'theme','question',sourceProject,true),'http://localhost');
 assert.equal(fromProject.searchParams.get('originProjectId'),sourceProject);
 assert.equal(fromProject.searchParams.get('projectId'),sourceProject);
 const register=new URL(auditRegisterHref('orion',fromProject.searchParams),'http://localhost');
 assert.equal(register.searchParams.get('pageView'),'register');
 assert.equal(register.searchParams.get('originProjectId'),sourceProject);
 assert.equal(register.searchParams.get('auditId'),null);
 assert.equal(register.searchParams.get('themeId'),null);
 assert.equal(projectAuditRegisterHref('orion',sourceProject),register.pathname+'?'+register.searchParams.toString());
 assert.equal(projectAuditRegisterHref('orion','project label'),null);
 const changed=new URLSearchParams(auditWorkspaceQuery(fromProject.searchParams,{projectId:otherProject,scopeStatus:'open'}));
 const evidence=new URL(auditEvidenceRegisterHref('orion',{auditId,projectId:otherProject,search:changed}),'http://localhost');
 const back=new URL(auditEvidenceReturnHref('orion',evidence.searchParams.get('auditContext'))!,'http://localhost');
 assert.equal(back.searchParams.get('originProjectId'),sourceProject);
 assert.equal(back.searchParams.get('projectId'),otherProject);
 assert.equal(back.searchParams.get('scopeStatus'),'open');
});

test('return to project requires a canonical server-approved identity in the active tenant',()=>{
 const id='03f579f7-7552-43da-89d7-cb9f02382298',active={id:'tenant-a',slug:'orion'};
 assert.equal(auditReturnProjectId('orion',id.toUpperCase(),id,active,['projects']),id);
 assert.equal(auditReturnProjectId('nexa',id,id,active,['projects']),null);
 assert.equal(auditReturnProjectId('orion',id,null,active,['projects']),null);
 assert.equal(auditReturnProjectId('orion',id,id,active,['quality']),null);
 assert.equal(auditReturnProjectId('orion','https://other.example',id,active,['projects']),null);
});

test('only an unavailable registry permits a verified project audit read in isolation',()=>{
 const projectId='03f579f7-7552-43da-89d7-cb9f02382298',auditId='03f579f7-7552-43da-89d7-cb9f02382299';
 assert.deepEqual(auditUnavailableRegistryDetail(503,auditId,projectId,projectId,true),{auditId,projectId});
 for(const status of [undefined,400,401,403,404])assert.equal(auditUnavailableRegistryDetail(status,auditId,projectId,projectId,true),null);
 assert.equal(auditUnavailableRegistryDetail(503,auditId,projectId,null,true),null);
 assert.equal(auditUnavailableRegistryDetail(503,auditId,projectId,projectId,false),null);
 assert.equal(auditUnavailableRegistryDetail(503,'unknown',projectId,projectId,true),null);
 const workspace=readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8');
 const panel=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 assert.match(workspace,/scopedDetail&&showAuditDetail\(scopedDetail.auditId,scopedDetail.projectId,undefined,true\)/);
 assert.match(workspace,/readOnly=\{readOnly\}/);
 assert.match(panel,/if\(readOnly\)\{\s*if\(query.data.audit\?\.id!==audit.id\|\|query.data.audit\?\.project_id!==projectId\)/);
});
test('an independently authorized audit keeps the procedures register reachable when the global read returns 503',()=>{
 const auditId='03f579f7-7552-43da-89d7-cb9f02382298',projectId='28b02325-b080-4fe4-acd6-1bfb53dcd19c';
 const search=new URLSearchParams({auditId,projectId,originProjectId:projectId,pageView:'history',view:'theme',scopeStatus:'open'});
 const scoped=auditUnavailableRegistryDetail(503,auditId,projectId,projectId,true);
 assert.ok(scoped);
 const href=auditEvidenceRegisterHref('orion',{...scoped,search});
 const register=new URL(href,'http://localhost');
 assert.equal(register.pathname,'/orion/qualite/documents');
 assert.equal(register.searchParams.get('view'),'register');
 assert.equal(register.searchParams.has('projectId'),false);
 assert.equal(register.searchParams.has('ged_document'),false);
 const back=auditEvidenceReturnHref('orion',new URLSearchParams(register.search).get('auditContext'));
 assert.ok(back);
 assert.deepEqual(Object.fromEntries(new URL(back,'http://localhost').searchParams),Object.fromEntries(search));
 const workspace=readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8');
 assert.match(workspace,/canOpenScopedEvidence=Boolean\(activeTenant&&\(activeTenant\.id===orgId\|\|activeTenant\.slug===orgId\)&&allowedModules\.includes\('quality'\)\)/);
 assert.match(workspace,/auditUnavailableRegistryDetail\([^\n]+authorizedReturn,canOpenScopedEvidence\)/);
 assert.match(workspace,/scopedEvidenceHref=scopedDetail&&search\.getAll\('auditId'\)\.length===1&&search\.getAll\('projectId'\)\.length===1/);
 assert.match(workspace,/scopedEvidenceHref&&<Link href=\{scopedEvidenceHref\} prefetch=\{false\} onClick=\{event=>guardReturn\(event,scopedEvidenceHref\)\}/);
 assert.match(workspace,/Browse the procedures and evidence register/);
 assert.match(workspace,/Consulter le registre des procédures et preuves/);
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
 for(const key of ['auditId','projectId','originProjectId']){
  const ambiguous=new URLSearchParams(query);
  ambiguous.append(key,projectId);
  ambiguous.append(key,projectId);
  assert.equal(auditEvidenceReturnHref('nexa',ambiguous.toString()),null);
 }
 assert.equal(auditEvidenceReturnHref('nexa',query.toString()+'&scopeSearch='+'x'.repeat(6000)),null);
 const fromLargeScope=new URL(auditEvidenceRegisterHref('nexa',{auditId,projectId,search:new URLSearchParams({scopeSearch:'x'.repeat(6000),scopeStatus:'open'})}),'http://localhost');
 assert.ok(auditEvidenceReturnHref('nexa',fromLargeScope.searchParams.get('auditContext'))?.includes('scopeStatus=open'));
});
test('visible navigation binds to authorized project records and keeps historical scores out of theme metrics',()=>{
 const project=readFileSync('src/components/projects/ProjectAuditArrow.tsx','utf8');
 const workspace=readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8');
 const panel=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 assert.match(project,/active\.id===orgId\|\|active\.slug===orgId/);
 assert.match(project,/auditProjectId\(audit\?\.id\)===latestId&&auditProjectId\(audit\?\.project_id\)===scopedProjectId/);
 assert.match(project,/if\(theme\)router\.push\(auditRecordHref\(orgId,latestId,theme\.id,undefined,scopedProjectId,true\)\)/);
 assert.match(project,/const auditDenied=\['401','403','404'\]\.includes/);
 assert.match(project,/const auditHref=canOpenQuality&&scopedProjectId&&latestId&&!auditDenied/);
 assert.match(project,/query.error\?\.message==='503'\?<AuditComplianceArrow scores=\{\{\}\} context=\{status\} referenceOnly\/>:status/);
 assert.match(project,/<P6EmptyState[^\n]+action=\{actionsBar\}/);
 assert.match(project,/scores = Object\.fromEntries\(model\.themes\.map\(row=>\[row\.arrowKey,row\.metrics\.score\]\)\)/);
 assert.match(workspace,/href=\{registerHref\} prefetch=\{false\} onClick=\{event=>guardReturn\(event,registerHref\)\} className=\{goldenSecondaryButtonClassName\}><ArrowLeft/);
 assert.match(workspace,/ArrowLeft size=\{16\} aria-hidden\/>\{english\?'Back to audit register':'Retour au registre'\}/);
 assert.match(workspace,/ArrowLeft size=\{16\} aria-hidden\/>\{english\?'Back to project':'Retour au projet'\}/);
 assert.match(project,/english\?'Open audit':'Ouvrir l’audit'\}<ArrowRight size=\{16\} aria-hidden/);
 assert.match(workspace,/tenantActive=Boolean\(activeTenant&&query\.data&&activeTenant\.id===query\.data\.organizationId\)/);
 assert.match(workspace,/canOpenProjects=tenantActive&&allowedModules\.includes\('projects'\)/);
 assert.match(workspace,/returnProjectId&&<Link href=\{auditProjectHref\(orgId,returnProjectId\)\}/);
 assert.match(workspace,/header: <P6PageHeader[^\n]+actions=\{returnActions\}/);
 assert.match(workspace,/canOpenQuality&&<Link href=\{auditNonconformitiesHref\(orgId,selected\.projectId\)\}/);
 assert.match(workspace,/canOpenQuality&&<Link href=\{auditActionsHref\(orgId,selected\.projectId\)\}/);
 const route=readFileSync('src/app/[orgId]/(protected)/qualite/audit/page.tsx','utf8');
 assert.match(route,/requireOrganizationAccess\(\{orgId,\.\.\.PILOT_ROUTE_POLICIES.projectDetail,resource:\{type:'project',id:projectId\}\}\)/);
 assert.match(workspace,/evidenceHref=selected&&canOpenQuality\s*\?auditEvidenceRegisterHref\(orgId,\{auditId:selected\.id,projectId:selected\.projectId,search\}\)/);
 assert.match(workspace,/evidenceHref&&<Link href=\{evidenceHref\} prefetch=\{false\} onClick=\{event=>guardReturn\(event,evidenceHref\)\}/);
 assert.match(workspace,/guardReturn\(event,auditNonconformitiesHref\(orgId,selected\.projectId\)\)/);
 assert.match(workspace,/guardReturn\(event,auditActionsHref\(orgId,selected\.projectId\)\)/);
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
 assert.match(documents,/selectedGedHref=selected&&canReturnToAudit&&canReadGed\?qualityEvidenceDocumentHref\(orgId,selected\.id,searchParams\):null/);
 assert.match(documents,/selectedGedHref&&<P6DocumentVersionHistory/);
 assert.match(documents,/selectedGedHref&&<Link[^>]*href=\{selectedGedHref\}/);
 assert.match(documents,/canReturnToAudit=Boolean\(active&&\(active\.id===orgId\|\|active\.slug===orgId\)&&allowedModules\.includes\('quality'\)\)/);
 assert.match(documents,/canReturnToAudit\?auditEvidenceReturnHref\(orgId,scope\.auditContext\):null/);
 assert.match(documents,/actions=\{auditReturnAction\}/);
 assert.match(documents,/footer=\{<div[^>]*>\{auditReturnAction\}/);
 assert.doesNotMatch(documents,/auditId|auditFolder/);
});

test('Project 360 audit responses open the exact question in the same project and keep the return context',()=>{
 const projectId='11111111-1111-4111-8111-111111111111';
 const auditId='22222222-2222-4222-8222-222222222222';
 const questionId='33333333-3333-4333-8333-333333333333';
 const otherProject='44444444-4444-4444-8444-444444444444';
 const response={project_id:projectId,audit_id:auditId,question_id:questionId};
 const audits=[{id:auditId,project_id:projectId,archived_at:null}];
 const href=projectAuditResponseHref('asteria demo',projectId,response,audits);
 assert.ok(href);
 const url=new URL(href,'http://localhost:3000');
 assert.equal(url.pathname,'/asteria%20demo/qualite/audit');
 assert.deepEqual(Object.fromEntries(url.searchParams),{auditId,projectId,originProjectId:projectId,questionId});
 assert.equal(projectAuditResponseHref('asteria',otherProject,response,audits),null);
 assert.equal(projectAuditResponseHref('asteria',projectId,response,[]),null);
 assert.equal(projectAuditResponseHref('asteria',projectId,response,[{...audits[0],archived_at:'2026-11-13'}]),null);
 assert.equal(projectAuditResponseHref('asteria',projectId,response,[{...audits[0],project_id:otherProject}]),null);
 assert.equal(projectAuditResponseHref('asteria',projectId,{...response,question_id:undefined},audits),null);
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(project,/canReadProjectAudit = active\?\.id === data\.organization\.id[\s\S]*?allowedModules\.includes\('projects'\) && allowedModules\.includes\('quality'\)/);
 assert.match(project,/canReadProjectAudit \? projectAuditResponseHref\(orgId,id,row,data\.projectAudits\) : null/);
 assert.match(project,/english \? 'Open audit question' : 'Ouvrir la question d’audit'/);
});

test('audit return links apply the same dirty-form guard as the workflow selector',()=>{
 const workspace=readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8');
 assert.match(workspace,/href=\{registerHref\}[^>]*?onClick=\{event=>guardReturn\(event,registerHref\)\}/);
 assert.match(workspace,/onClick=\{event=>guardReturn\(event,auditProjectHref\(orgId,returnProjectId\)\)\}/);
 assert.match(workspace,/event\.preventDefault\(\);\s*guardNavigation\(\(\)=>router\.push\(href\)\)/);
 assert.match(workspace,/event\.metaKey\|\|event\.ctrlKey\|\|event\.shiftKey\|\|event\.altKey/);
});
