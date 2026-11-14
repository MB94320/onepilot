import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pilotageAlertSourceHref} from '../../src/lib/pilotage/alertSourceNavigation.ts';
import {pilotageRegisterWorkspaceDefaults} from '../../src/lib/pilotage/registerContext.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const project='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

test('project alert drill-downs preserve the exact scope expected by each governed register',()=>{
 assert.equal(pilotageAlertSourceHref('Asteria Industries','risks',project),`/Asteria%20Industries/qualite/risques?projectId=${project}`);
 assert.equal(pilotageAlertSourceHref('asteria','deliverables',project),`/asteria/qualite/livrables?projectId=${project}`);
 assert.equal(pilotageAlertSourceHref('asteria','nonconformities',project),`/asteria/qualite/non-conformite?projectId=${project}`);
 assert.equal(pilotageAlertSourceHref('asteria','objectives',project),`/asteria/pilotage/objectifs?pilotage_project=${project}&pilotage_status=blocked`);
 assert.equal(pilotageAlertSourceHref('asteria','objectives',null),'/asteria/pilotage/objectifs?pilotage_status=blocked');
 assert.equal(pilotageAlertSourceHref('asteria','risks',null),'/asteria/qualite/risques');
});

test('malformed or ambiguous project identities never widen an alert link',()=>{
 for(const value of ['AST-PRJ-42','../projects','',`${project}&projectId=${project}`]){
  assert.equal(pilotageAlertSourceHref('asteria','risks',value),null);
 }
 assert.equal(pilotageAlertSourceHref('','risks',project),null);
});

test('the blocked-objective alert opens the mounted register and survives a refresh with its exact filter',()=>{
 const href=pilotageAlertSourceHref('asteria','objectives',project)!;
 const url=new URL(href,'http://localhost');
 const restored=readWorkspaceQuery(url.searchParams,pilotageRegisterWorkspaceDefaults);
 assert.equal(url.pathname,'/asteria/pilotage/objectifs');
 assert.equal(restored.pilotage_project,project);
 assert.equal(restored.pilotage_status,'blocked');
 assert.equal(restored.pilotage_view,'pilotage');
 const route=readFileSync('src/app/[orgId]/(protected)/pilotage/objectifs/page.tsx','utf8');
 assert.match(route,/PilotageModulePage params=\{params\} mode="objectives"/);
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(page,/status=workspace\.pilotage_status/);
 assert.match(page,/!status \|\| row\.status === status/);
});

test('focused Pilotage reads the same project sources used by alert counts and renders governed links',()=>{
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 for(const source of ['project_risks','project_nonconformities','project_deliverables']){
  assert.match(page,new RegExp(`project&&qualityAllowed\\?read\\('${source}'[^\\n]+projectId:project\\.id`));
 }
 assert.match(page,/if\(project&&!qualityAllowed\)unavailableSources\.push\('project_risks','project_nonconformities','project_deliverables'\)/);
 assert.match(page,/allowedQualityOrganizationId=allowedModules\.includes\('quality'\)\?active\?\.id\?\?null:null/);
 assert.match(page,/objectiveMeasurements, financials, risks, nonconformities, deliverables/);
 assert.match(page,/const href=active\?\.id===data\.organization\.id && allowedModules\.includes\(item\.module\)[\s\S]*?pilotageAlertSourceHref\(orgId,item\.source as PilotageAlertSource,focusedProject\?\.id\?\?null\):null/);
 assert.match(page,/action=\{href\?<Link href=\{href\} className=\{goldenSecondaryButtonClassName\}/);
 assert.doesNotMatch(page,/href=\{'\/'\+encodeURIComponent\(orgId\)\+item\.href\}/);
 assert.doesNotMatch(page,/pilotageAlertSourceHref\([^\n]+\)!/);
});

test('a valid project focus exposes Pilotage and Alerts but never the unsupported Analysis view',()=>{
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(page,/const tab:Tab=workspace\.pilotage_view==="alerts"\|\|!focus&&workspace\.pilotage_view==="analyses"\?workspace\.pilotage_view:"pilotage"/);
 assert.match(page,/selector: \(!focus\|\|focusedProject\) && <P6WorkflowSelector<Tab>/);
 assert.match(page,/\.\.\.\(!focus\?\[\{key:"analyses" as const,label:reportCopy\.navigation\.analyses\}\]:\[\]\),\{key:"alerts"/);
});
