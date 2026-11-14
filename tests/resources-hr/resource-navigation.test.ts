import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceNavigationSelection,resourceNavigationGroup,resourceWorkspaceNavigation} from '../../src/lib/hr/resourceNavigation.ts';
import {resource360TimeContext,resource360TimeCopy,resource360TimeDefaults,resource360TimeHref,validResource360Period} from '../../src/lib/hr/resource360TimeNavigation.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
test('RH aliases select their existing canonical workspace without inventing destinations',()=>{
 const links=[{href:'/rh'},{href:'/rh/temps-activites'},{href:'/rh/entretiens'}];
 for(const alias of ['/rh/pointage','/rh/pointages','/rh/temps','/rh/activites','/rh/temps-et-activites'])assert.equal(resourceNavigationSelection(alias,links),'/rh/temps-activites');
 assert.equal(resourceNavigationSelection('/rh/temps-activites',links),'/rh/temps-activites');assert.equal(resourceNavigationSelection('/rh/objectifs',links),'/rh/entretiens');assert.equal(resourceNavigationSelection('/rh',links),'/rh');assert.equal(resourceNavigationSelection('/rh/not-allowed',links),undefined);
 assert.equal(resourceNavigationGroup('/rh/onboarding'),'Parcours RH');
});
test('seven Golden destinations follow the requested lifecycle order and preserve existing routes',()=>{
 const paths=['/rh','/rh/architecture','/rh/ressources','/rh/charge','/rh/absences','/rh/temps-activites','/rh/competences','/rh/recrutement','/rh/onboarding','/rh/entretiens'];
 const links=paths.map(href=>({href,label:href})),reachable=new Set<string>();
 for(const path of paths){const nav=resourceWorkspaceNavigation(path,links);assert.ok(nav.selected);assert.equal(nav.primary.length,7);nav.primary.forEach(item=>reachable.add(item.href));nav.secondary.forEach(item=>reachable.add(item.href));}
 assert.deepEqual([...reachable].sort(),[...paths,'/rh?rh.tab=analytics'].sort());
 assert.deepEqual(resourceWorkspaceNavigation('/rh',links).primary.map(item=>item.label),['Vue d’ensemble','Parcours RH','Ressources','Staffing & capacité','Temps & absences','Compétences','Analyses']);
 assert.equal(resourceWorkspaceNavigation('/rh',links,'analytics').selected,'/rh?rh.tab=analytics');
 assert.equal(resourceWorkspaceNavigation('/rh/architecture',links).selected,'/rh/ressources');
 assert.equal(resourceWorkspaceNavigation('/rh/temps-activites',links).selected,'/rh/temps-activites');
 assert.equal(resourceWorkspaceNavigation('/rh/objectifs',links).selected,'/rh/onboarding');
 assert.equal(resourceWorkspaceNavigation('/rh/not-allowed',links).selected,undefined);
});

test('Ressources and Architecture compose the shared shell with complete reads and separate subnavigation', () => {
 const routes = [
  {path: 'ressources', editor: 'HrMemberForm', scope: 'HrDirectoryFilters'},
  {path: 'architecture', editor: 'ReferenceCreatePanel', scope: 'ScopePanel'},
 ];
 for (const route of routes) {
  const page = readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/' + route.path + '/page.tsx', import.meta.url), 'utf8');
  const shell = page.slice(page.indexOf('<P6PageShell composition={{'));
  assert.match(shell, /header: <P6PageHeader/);
  assert.match(shell, /primaryAction=/);
  assert.ok(shell.indexOf('<' + route.editor) > shell.indexOf('form: '));
  assert.ok(shell.indexOf('<' + route.editor) < shell.indexOf('kpis: '));
  assert.ok(shell.includes('scope: <' + route.scope));
  assert.ok(shell.indexOf('<BusinessWorkflowNav') > shell.indexOf('selector: '));
  assert.match(page, /resourcePagedCollection(?:<[^(\r\n]+>)?\s*\([\s\S]+?\.range\s*\(\s*from\s*,\s*to\s*\)/);
 }
 const directory = readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/ressources/page.tsx', import.meta.url), 'utf8');
 assert.match(directory, /auditError[\s\S]+?auditPending[\s\S]+?<P6Loading[\s\S]+?<AuditHistoryPanel/);
});

test('Resource 360 links to absence preparation only from a fresh tenant-scoped read with both modules',()=>{
 const page=readFileSync(new URL('../../src/components/hr/Resource360.tsx',import.meta.url),'utf8');
 assert.match(page,/person\.value\.data\?\.id!==employeeId\)throw Error\('RESOURCE_IDENTITY_UNAVAILABLE'\)/); assert.match(page,/resourceId:resource\.id/);
 assert.match(page,/resourceOrigin=valid&&query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&!tenantLoading&&!tenantError&&active\?\.id===organizationId/);
 assert.match(page,/assistantHref=resourceOrigin&&allowedModules.includes\('documents'\)\s*\?pulseResourceLaunchHref\(resourceOrigin,employeeId,period.from,period.to,section\):null/);
 assert.match(page,/aria-label="Actions Ressource 360"[\s\S]+?assistantHref&&<Link className=\{goldenSecondaryButtonClassName\} href=\{assistantHref\} prefetch=\{false\}/);
 assert.match(page,/<P6PulseIcon className="h-4 w-4" aria-hidden\/>\{english\?'Prepare leave review with P6ONE Pulse':'Préparer la lecture des absences avec P6ONE Pulse'\}/);
});

test('assignment tables link the authorized project and resource without depending on edit rights',()=>{
 const resource=readFileSync(new URL('../../src/components/hr/Resource360.tsx',import.meta.url),'utf8');
 const project=readFileSync(new URL('../../src/components/projects/ProjectStaffingPanel.tsx',import.meta.url),'utf8');
 const directory=readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/ressources/page.tsx',import.meta.url),'utf8');
 assert.match(resource,/projectsRoot=active&&active.id===organizationId&&allowedModules.includes\('projects'\)/);
 assert.match(resource,/actions=\{projectsRoot\?r=>r.project&&canonicalResourceId.test\(r.project_id\)\?<Link[^>]+prefetch=\{false\}[^>]+r.project_id\)\}\?view=team/);
 assert.match(project,/resourcesOrgId=!loading&&!error&&!switching&&active&&\(active.id===orgId\|\|active.slug===orgId\)&&allowedModules.includes\('resources'\)/);
 assert.match(project,/resourcesRoot=resourcesOrgId\?/);
 assert.match(project,/resourcesRoot&&peopleById.has\(r.employee_id\)&&canonicalId.test\(r.employee_id\)\?resourceAssignmentHref/);
 assert.match(project,/new URLSearchParams\(\{resource:row.employee_id,'resource.section':'assignments'\}\)/);
 assert.match(project,/params.set\('resource.from',row.start_date\)/);
 assert.match(project,/params.set\('resource.to',\(end-start\)\/86_400_000<=366\?row.end_date:row.start_date\)/);
 assert.match(project,/resourcesRoot&&<Link[^>]+href=\{`\$\{resourcesRoot\}\/charge\?projectId=/);
 assert.match(project,/canEdit=data.canWrite&&\['draft','proposed','planned'\].includes\(r.assignment_status\)/);
 assert.match(directory,/useWorkspaceQuery\(\{resource:''\}\)/);
 assert.match(resource,/from:'resource.from',to:'resource.to',section:'resource.section'/);
});

test('Resource 360 opens the exact Time period and restores its source section after reloading',()=>{
 const employeeId='7105d9c8-e226-49ec-93c4-2e75625d7512',prefix='https://localhost';
 const href=resource360TimeHref('asteria-industries',employeeId,'2026-03-24','2026-03-31','assignments');
 assert.ok(href);
 const target=new URL(href,prefix);
 assert.equal(target.pathname,'/asteria-industries/rh/temps-activites');
 assert.equal(target.searchParams.get('resource'),employeeId);
 const params=new URLSearchParams(target.search);
 const context=resource360TimeContext('asteria-industries',params,[{id:employeeId}]);
 assert.ok(context);
 assert.deepEqual([context.employeeId,context.from,context.to],[employeeId,'2026-03-24','2026-03-31']);
 const back=new URL(context.returnHref,prefix);
 assert.equal(back.pathname,'/asteria-industries/rh/ressources');
 assert.deepEqual(Object.fromEntries(back.searchParams),{resource:employeeId,'resource.from':'2026-03-24','resource.to':'2026-03-31','resource.section':'assignments'});
 const cleared=new URLSearchParams(mergeWorkspaceQuery(params,resource360TimeDefaults,resource360TimeDefaults));
 assert.deepEqual(Object.fromEntries(cleared),{tab:'entries',resource:employeeId});
 assert.equal(resource360TimeCopy(true).back,'Return to Resource 360');
 assert.equal(resource360TimeCopy(false).open,'Voir les pointages de cette période');
});

test('Resource 360 Time rejects missing resource visibility, malformed periods and duplicate scope',()=>{
 const employeeId='7105d9c8-e226-49ec-93c4-2e75625d7512';
 const params=new URLSearchParams({resource:employeeId,timeResourceFrom:'2026-03-01',timeResourceTo:'2026-03-31',timeResourceSection:'overview'});
 assert.equal(resource360TimeContext('nexa',params,[]),null);
 assert.equal(validResource360Period('2026-02-30','2026-03-31'),false);
 assert.equal(validResource360Period('2026-03-31','2026-03-01'),false);
 assert.equal(validResource360Period('2026-03-01','2027-04-01'),false);
 assert.equal(validResource360Period('2028-02-29','2028-02-29'),true);
 assert.equal(resource360TimeHref('nexa',employeeId,'2026-03-01','2026-03-31','https://outside.invalid'),null);
 for (const key of ['resource','timeResourceFrom','timeResourceTo','timeResourceSection']){
  const duplicate=new URLSearchParams(params);
  duplicate.append(key,params.get(key)!);
  assert.equal(resource360TimeContext('nexa',duplicate,[{id:employeeId}]),null);
 }
});

test('the Resource 360 Time navigation mounts guarded actions and the dated read-only scope',()=>{
 const resource=readFileSync(new URL('../../src/components/hr/Resource360.tsx',import.meta.url),'utf8');
 const time=readFileSync(new URL('../../src/components/hr/HrTimeActivitiesPage.tsx',import.meta.url),'utf8');
 const timeRoute=readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/temps-activites/page.tsx',import.meta.url),'utf8');
 assert.match(resource,/query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&!tenantLoading&&!tenantError&&active\?\.id===organizationId/);
 assert.match(resource,/href=\{timeHref\} prefetch=\{false\}>\{timeCopy.open\}/);
 assert.match(timeRoute,/<HrTimeActivitiesPage params=\{params\}/);
 assert.match(time,/resourceContextRequested&&!resourceContextChecking&&!assignmentRequested&&capabilities.canRead&&active\?\.id===data.organization.id/);
 assert.match(time,/row.employee_id===resourceContext.employeeId&&row.activity_date>=resourceContext.from&&row.activity_date<=resourceContext.to/);
 assert.match(time,/href=\{resourceContext.returnHref\} prefetch=\{false\}>\{resourceContextCopy.back\}/);
 assert.match(time,/P6CoverageNotice title=\{resourceContextCopy.unavailable\}/);
});
