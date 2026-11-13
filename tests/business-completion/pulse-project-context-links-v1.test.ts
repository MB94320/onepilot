import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pulseProjectContextLinks} from '../../src/lib/business/assistantPreparationContext.ts';

const project='A1111111-1111-4111-8111-111111111111';

test('resolved Pulse project context opens only tenant-local entitled Project and Finance routes',()=>{
 const links=pulseProjectContextLinks('Asteria Industries',project,['projects','finance','documents']);
 assert.deepEqual(links,[
  {id:'project',module:'projects',href:'/Asteria%20Industries/projects/a1111111-1111-4111-8111-111111111111?view=finance'},
  {id:'finance',module:'finance',href:'/Asteria%20Industries/finance/marges?finance_project=a1111111-1111-4111-8111-111111111111'},
 ]);
 for(const link of links){const url=new URL(link.href,'http://localhost');assert.equal(url.origin,'http://localhost');assert.equal(url.searchParams.has('returnTo'),false);}
});

test('missing entitlement, invalid UUID and empty tenant fail closed',()=>{
 assert.deepEqual(pulseProjectContextLinks('orion',project,['projects']).map(link=>link.id),['project']);
 assert.deepEqual(pulseProjectContextLinks('orion',project,['finance']).map(link=>link.id),['finance']);
 assert.deepEqual(pulseProjectContextLinks('orion',project,['documents']),[]);
 assert.deepEqual(pulseProjectContextLinks('orion','AST-PRJ-42',['projects','finance']),[]);
 assert.deepEqual(pulseProjectContextLinks('',project,['projects','finance']),[]);
});

test('P6ONE Pulse binds resolved server facts to localized contextual links without starting inference',()=>{
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/projectFacts\.data\?pulseProjectContextLinks\(orgId,projectFacts\.data\.projectId,modules\):\[\]/);
 assert.match(page,/link\.id==='finance'\?copy\.openProjectFinance:link\.id==='quality'\?copy\.openProjectQuality:copy\.openProject/);
 assert.match(page,/projectContext:'Routes contextualisées autorisées'/);
 assert.match(page,/projectContext:'Authorized contextual routes'/);
 const contextual=page.slice(page.indexOf('const projectContextLinks='),page.indexOf('const requestedDocumentQuery='));
 assert.doesNotMatch(contextual,/analyzePulseProject|P6ONE_PULSE_LOCAL|fetch\(/);
});
