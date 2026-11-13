import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditRegistryEntries,auditRegistrySummary,auditRegistryThemeAnalysis,auditRegistryViews} from '../../src/lib/projects/auditRegistry.ts';
import {operationalStatusEntry} from '../../src/lib/business/taxonomies.ts';
import {projectFieldOptions} from '../../src/lib/projects/projectFieldReferences.ts';
const projects=[{id:'p1',code:'P1',name:'Premier'},{id:'p2',code:'P2',name:'Second'}];
const snapshot={id:'QUALITY_TARGET_P6ONE',version:1,source_reference:'PRIVATE_SOURCE',themes:[{id:'t',code:'QT-V1-A',name:'Thème',display_order:1,source_slide:5}],questions:[{id:'q',code:'P6Q1',theme_id:'t',weight:1,mandatory:true,source_question_id:'PRIVATE_Q'}]};
test('central register keeps every accessible audit across projects, not just the first/latest project',()=>{
 const audits:Record<string,unknown>[]=[{id:'a',project_id:'p1',audit_number:'A1',audit_date:'2026-01-01',workflow_stage:'planned',template_snapshot:snapshot},{id:'b',project_id:'p1',audit_number:'A2',audit_date:'2026-02-01',template_snapshot:snapshot},{id:'c',project_id:'p2',audit_number:'A3',audit_date:'2026-03-01',template_snapshot:snapshot},{id:'hidden',project_id:'not-readable',audit_number:'H'},{id:'archived',project_id:'p2',archived_at:'2026-01-02'}];
 const rows=auditRegistryEntries(audits,projects,[],[],[],[],[]);
 assert.deepEqual(rows.map(r=>r.id),['c','b','a']);assert.equal(new Set(rows.map(r=>r.projectId)).size,2);
 assert.ok(rows.every(r=>r.metrics.state==='incomplete'&&r.metrics.score===null));
 const serialized=JSON.stringify(rows);for(const source of ['PRIVATE_SOURCE','PRIVATE_Q','source_slide','template_snapshot','result_snapshot'])assert.ok(!serialized.includes(source));
 assert.equal(audits.length,5);
});
test('historical and incomplete assessments cannot manufacture conforming global KPIs',()=>{
 const rows=auditRegistryEntries([{id:'a',project_id:'p1',status:'completed',overall_score:88,decision:'approved_with_actions',template_snapshot:snapshot},{id:'b',project_id:'p2',template_snapshot:snapshot}],projects,[],[],[{audit_id:'a',question_id:'q',answer:'yes'}],[],[]);
 const result=auditRegistrySummary(rows);assert.equal(result.completed,1);assert.equal(result.conform,0);assert.equal(result.incomplete,1);assert.equal(result.unknown,1);
 assert.equal(rows.find(r=>r.id==='a')?.historicalScore,88);assert.ok(rows.every(r=>r.metrics.score===null));
});
test('audit planned/in-progress labels use their own governed lifecycle, not risk analysis wording',()=>{
 assert.equal(operationalStatusEntry('planned','project_audits').label,'Planifié');
 assert.equal(operationalStatusEntry('in_progress','project_audits').label,'En cours');
 assert.equal(operationalStatusEntry('in_progress','project_risks').label,'En analyse');
 assert.equal(projectFieldOptions('project_deliverables','status','planned')?.find(o=>o.value==='planned')?.label,'Planifié');
 const unknown=auditRegistryEntries([{id:'a',project_id:'p1'}],projects,[],[],[],[],[]);
 assert.equal(auditRegistrySummary(unknown).inProgress,0);
});

test('theme analysis compares canonical evaluations without averaging or reconstructing historical results',()=>{
 const rows=auditRegistryEntries([{id:'a',project_id:'p1',template_version:1,template_snapshot:snapshot},{id:'b',project_id:'p2',status:'completed',overall_score:88,template_snapshot:snapshot}],projects,[],[],[],[],[]);
 const analysis=auditRegistryThemeAnalysis(rows);
 assert.equal(analysis.length,1);assert.equal(analysis[0].auditId,'a');assert.equal(analysis[0].themeId,'t');
 assert.equal(analysis[0].metrics,rows.find(r=>r.id==='a')!.themes[0].metrics);
 assert.equal(analysis[0].metrics.state,'incomplete');assert.equal(analysis[0].metrics.score,null);
 const source=readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8');
 assert.match(source,/label="Analyse de conformité par thème"/);assert.match(source,/Ouvrir le thème/);
});
test('cross-audit canonical actions and NC are deduplicated, not copied',()=>{
 const rows=auditRegistryEntries([{id:'a',project_id:'p1',template_snapshot:snapshot},{id:'b',project_id:'p1',template_snapshot:snapshot}],projects,[],[],[],[{id:'act',project_id:'p1',priority:'critical',status:'open'}],[{id:'nc',project_id:'p1',severity:'major',status:'open'}]);
 const result=auditRegistrySummary(rows);assert.equal(result.actions,1);assert.equal(result.ncs,1);assert.equal(result.conform,0);
});
test('central audit register retains a critical closed action until its closure is proven and approved',()=>{
 const audits=[{id:'a',project_id:'p1',template_snapshot:snapshot}];
 const action={id:'act',project_id:'p1',priority:'critical',status:'closed'};
 const pending=auditRegistryEntries(audits,projects,[],[],[],[action],[]);
 assert.equal(auditRegistrySummary(pending).actions,1);
 const approved={...action,closure_validated:true,closure_validated_by:'actor',closure_validated_at:'2026-10-18',closed_at:'2026-10-18',proof_reference:'QA proof'};
 assert.equal(auditRegistrySummary(auditRegistryEntries(audits,projects,[],[],[],[approved],[])).actions,0);
 assert.equal(action.status,'closed');
});
test('Audit uses the standard Quality shell with project as filter/column and no global project selector',()=>{
 const source=readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8');
 assert.doesNotMatch(source,/label="Projet audité"|projects\[0\]|<ProjectQualityAudits/);
 assert.match(source,/<P6PageShell composition=\{\{/);
 assert.match(source,/header:\s*<P6PageHeader/);
 assert.match(source,/kpis:[^\n]*<P6KpiGroup/);
 assert.match(source,/scope:[^\n]*<GoldenFilterPanel title="Périmètre Qualité"/);
 assert.match(source,/selector:\s*<P6WorkflowSelector label="Vue Qualité"/);
 assert.match(source,/key:'project',label:'N° projet'/);assert.match(source,/fileName:'p6one-registre-audits'/);
 assert.deepEqual(auditRegistryViews.map(v=>v.label),['Synthèse','Registre','Audit','Comparaison des thèmes','Graphiques','Actions & NC','Historique']);
 assert.match(source,/query.isPending\?<P6EmptyState/);
 assert.match(source,/query.error\?'Périmètre indisponible/);
 assert.match(readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8'),/item.key==='summary'\?'Pilotage et validation'/);
});
test('central read projection retains chart contract, normal guards, privacy and bounded exhaustive loading',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/quality/audits/route.ts','utf8');
 for(const guard of ['getUiContext','p6one_authorize','p6_feature_authorized','p6_project_record_detail','requireProjectEditAccess'])assert.ok(route.includes(guard));
 assert.match(route,/searchParams.get\('view'\)==='registry'/);assert.match(route,/auditPublicReadModel\(\{projects,audits:scopedAudits/);
 assert.match(route,/SCOPE_TOO_LARGE/);assert.match(route,/cache-control|Cache-Control/);
 assert.doesNotMatch(route,/service_role|signJwt|GRANT |CREATE POLICY/i);
 const form=readFileSync('src/components/quality/AuditRegistryRecordDrawer.tsx','utf8');
 assert.match(form,/size="xl" expandable/);assert.match(form,/auditMetadataOptionalPatch\(values,record\)/);
 assert.match(form,/canWrite/);
 assert.match(form,/query.isPending&&!query.error\?'Chargement de l’audit':'Audit indisponible'/);
 assert.match(form,/query.refetch\(\)/);
 const chart=readFileSync('src/components/p6/P6ChartCard.tsx','utf8');
 assert.match(chart,/<ProjectVisualActions[^]*betweenActions=\{<DataExportMenu/);
});
