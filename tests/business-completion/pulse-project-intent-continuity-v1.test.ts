import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pulseProjectContextLinks,pulseProjectIntentView} from '../../src/lib/business/assistantPreparationContext.ts';

const project='a1111111-1111-4111-8111-111111111111';

test('each Project intent opens the matching canonical Project 360 source view',()=>{
 assert.equal(pulseProjectIntentView('project-milestones'),'planning');
 for(const intent of ['project-summary','project-deviation','project-report'])assert.equal(pulseProjectIntentView(intent),'cockpit');
 assert.equal(pulseProjectIntentView('invented'),'cockpit');
 const milestone=pulseProjectContextLinks('asteria',project,['projects','finance'],'project-milestones');
 assert.equal(milestone[0].href,`/asteria/projects/${project}?view=planning`);
 assert.equal(milestone[1].href,`/asteria/finance/marges?finance_project=${project}`);
});

test('unknown or missing intent never falls through to Finance as the Project source view',()=>{
 for(const intent of [undefined,null,'finance-margin']){
  const projectLink=pulseProjectContextLinks('asteria',project,['projects'],intent)[0];
  assert.equal(projectLink.href,`/asteria/projects/${project}?view=cockpit`);
  assert.doesNotMatch(projectLink.href,/view=finance/);
 }
});

test('the active Pulse page derives source navigation from the selected authorized intent',()=>{
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/pulseProjectContextLinks\(orgId,projectSource\.projectId,modules,intent\?\.id\)/);
 assert.match(page,/projectContextLinks\.map\(link=><Link/);
 assert.doesNotMatch(page,/projectSource\?pulseProjectContextLinks\(orgId,projectSource\.projectId,modules\):/);
});
