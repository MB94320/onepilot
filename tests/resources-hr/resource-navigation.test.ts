import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceNavigationSelection,resourceNavigationGroup,resourceWorkspaceNavigation} from '../../src/lib/hr/resourceNavigation.ts';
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

test('Resource 360 links to absence preparation only with a readable UUID and both modules in the active tenant',()=>{
 const page=readFileSync(new URL('../../src/components/hr/Resource360.tsx',import.meta.url),'utf8');
 assert.match(page,/return \{resourceId:person.data.id,measured/);
 assert.match(page,/assistantHref=query.isSuccess&&active&&active.id===organizationId\s*&&allowedModules.includes\('resources'\)&&allowedModules.includes\('documents'\)\s*&&resourceId&&canonicalResourceId.test\(resourceId\)/);
 assert.match(page,/documents\/automatisations\?assistant_domain=hr&assistant_intent=hr-absence&assistant_resource=\$\{encodeURIComponent\(resourceId\)\}`/);
 assert.match(page,/aria-label="Actions Ressource 360"[\s\S]+?assistantHref&&<Link className=\{goldenSecondaryButtonClassName\} href=\{assistantHref\} prefetch=\{false\}/);
  assert.match(page,/<P6PulseIcon className="h-4 w-4" aria-hidden\/>Préparer la lecture des absences avec P6ONE Pulse/);
});

test('assignment tables link the authorized project and resource without depending on edit rights',()=>{
 const resource=readFileSync(new URL('../../src/components/hr/Resource360.tsx',import.meta.url),'utf8');
 const project=readFileSync(new URL('../../src/components/projects/ProjectStaffingPanel.tsx',import.meta.url),'utf8');
 const directory=readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/ressources/page.tsx',import.meta.url),'utf8');
 assert.match(resource,/projectsRoot=active&&active.id===organizationId&&allowedModules.includes\('projects'\)/);
 assert.match(resource,/actions=\{projectsRoot\?r=>r.project&&canonicalResourceId.test\(r.project_id\)\?<Link[^>]+prefetch=\{false\}[^>]+r.project_id\)\}\?view=team/);
 assert.match(project,/resourcesRoot=active&&\(active.id===orgId\|\|active.slug===orgId\)&&allowedModules.includes\('resources'\)/);
 assert.match(project,/resourcesRoot&&peopleById.has\(r.employee_id\)&&canonicalId.test\(r.employee_id\)\?resourceAssignmentHref/);
 assert.match(project,/new URLSearchParams\(\{resource:row.employee_id,'resource.section':'assignments'\}\)/);
 assert.match(project,/params.set\('resource.from',row.start_date\)/);
 assert.match(project,/params.set\('resource.to',\(end-start\)\/86_400_000<=366\?row.end_date:row.start_date\)/);
 assert.match(project,/resourcesRoot&&<Link[^>]+href=\{`\$\{resourcesRoot\}\/charge\?projectId=/);
 assert.match(project,/canEdit=data.canWrite&&\['draft','proposed','planned'\].includes\(r.assignment_status\)/);
 assert.match(directory,/useWorkspaceQuery\(\{resource:''\}\)/);
 assert.match(resource,/from:'resource.from',to:'resource.to',section:'resource.section'/);
});
