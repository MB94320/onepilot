import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readPlanningWorkspace,planningWorkspaceQuery,planningWorkspaceViews} from '../../src/lib/projects/planningWorkspaceNavigation.ts';

test('each planning view and its independent filters survive serialized URL/F5 reconstruction',()=>{
 for(const view of planningWorkspaceViews){
  const initial=new URLSearchParams('projectId=qa-project&status=active&q=lot&start=2026-10-01&context=quality');
  const changed=new URLSearchParams(planningWorkspaceQuery(initial,{view}));
  assert.equal(readPlanningWorkspace(changed).view,view);
  assert.equal(readPlanningWorkspace(changed).filters.project,'qa-project');
  assert.equal(readPlanningWorkspace(changed).filters.search,'lot');
  assert.equal(changed.get('context'),'quality');
  const filtered=new URLSearchParams(planningWorkspaceQuery(changed,{filter:{key:'manager',value:'qa-owner'}}));
  assert.equal(readPlanningWorkspace(filtered).view,view);
  assert.equal(readPlanningWorkspace(filtered).filters.manager,'qa-owner');
  assert.equal(readPlanningWorkspace(filtered).filters.start,'2026-10-01');
 }
});
test('unknown view is fail-safe and explicit all-project scope overrides an initial project',()=>{
 assert.equal(readPlanningWorkspace(new URLSearchParams('view=unknown')).view,'wbs');
 assert.equal(readPlanningWorkspace(new URLSearchParams(),'qa').filters.project,'qa');
 assert.equal(readPlanningWorkspace(new URLSearchParams('projectId=all'),'qa').filters.project,'all');
 assert.equal(new URLSearchParams(planningWorkspaceQuery(new URLSearchParams('q=x&view=critical'),{filter:{key:'search',value:''}})).has('q'),false);
});
test('one canonical planning selector follows the KPI and scope in the shared Golden shell',()=>{
 const source=readFileSync(new URL('../../src/components/projects/ProjectManagementPage.tsx',import.meta.url),'utf8');
 assert.match(source,/<P6WorkflowSelector label=\{english\?"Planning view":"Vue Projet"\} items=\{tabs\}/);
 assert.doesNotMatch(source,/P6ViewSwitcher|Représentation du planning|Alertes du planning/);
 const shell=readFileSync(new URL('../../src/components/p6/P6Primitives.tsx',import.meta.url),'utf8');
 assert.match(source,/<P6PageShell[\s\S]*?composition=\{\{[\s\S]*?kpis:[\s\S]*?scope: qualityActionsWithoutVisibleRows \? undefined : <Filters[\s\S]*?selector: <>[\s\S]*?label=\{english\?"Planning view":"Vue Projet"\}/);
 assert.match(shell,/const pageSlots = \["navigation", "header", "form", "kpis", "scope", "selector"\]/);
 assert.match(shell,/pageSlots\.map\(slot=>composition\[slot\]&&<div key=\{slot\} data-p6-page-slot=\{slot\}/);
 assert.match(source,/planningWorkspaceQuery\(current,change\)/);
 assert.match(source,/new URLSearchParams\(window.location.search\)/);
 assert.match(source,/window.history.replaceState\(null/);
 for(const [en,fr] of [['Project','Projet'],['Status','Statut'],['Owner','Responsable']]){
  assert.ok(source.includes(`aria-label={actionEnglish?"${en}":"${fr}"}`));
 }
 for(const label of ['Client','Présence de risque'])assert.ok(source.includes(`aria-label="${label}"`));
});
