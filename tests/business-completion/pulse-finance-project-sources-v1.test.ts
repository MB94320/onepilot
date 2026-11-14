import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pulseProjectContextLinks} from '../../src/lib/business/assistantPreparationContext.ts';
import {assistantSelection} from '../../src/lib/business/assistantTopics.ts';

const project='a1111111-1111-4111-8111-111111111111';

test('Finance intents resolve a real project before opening the exact authorized register',()=>{
 for(const intent of ['finance-margin','finance-costs','finance-collection']){
  const selection=assistantSelection('finance',intent,'asteria',['finance','projects','documents']);
  assert.equal(selection.intent?.read,'project-context');
 }
 const margin=pulseProjectContextLinks('asteria',project,['finance','projects'],'finance-margin');
 assert.equal(margin.find(link=>link.id==='finance')?.href,`/asteria/finance/marges?finance_project=${project}`);
 const collections=pulseProjectContextLinks('asteria',project,['finance','projects'],'finance-collection');
 assert.equal(collections.find(link=>link.id==='collections')?.href,`/asteria/finance/recouvrement?finance_project=${project}`);
 assert.equal(pulseProjectContextLinks('asteria',project,['projects'],'finance-collection').some(link=>link.module==='finance'),false);
});

test('Pulse reuses the guarded project read and never starts analysis for a Finance source context',()=>{
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/intent\?\.read==="project"\|\|intent\?\.read==='project-context'/);
 assert.match(page,/intent\?\.read==='project'&&canReadProjectFacts/);
 assert.match(page,/projectErrorLabel\(projectFacts\.error\.message,copy\)/);
 assert.match(page,/link\.id==='collections'\?copy\.openProjectCollection/);
 const financeContext=page.slice(page.indexOf('const canReadProjectFacts='),page.indexOf('const requestedDocumentQuery='));
 assert.doesNotMatch(financeContext,/analyzePulseProject|P6ONE_PULSE_LOCAL/);
 for(const text of ['Ouvrir le recouvrement de ce projet','Open this project collections'])assert.ok(page.includes(text));
});
