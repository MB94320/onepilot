import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pulseProjectContextLinks,pulseProjectLaunchHref,pulseProjectReturnHref} from '../../src/lib/business/assistantPreparationContext.ts';

const project='A1111111-1111-4111-8111-111111111111';

test('resolved Pulse project context opens only tenant-local entitled Project and Finance routes',()=>{
 const links=pulseProjectContextLinks('Asteria Industries',project,['projects','finance','documents'],'project-summary');
 assert.deepEqual(links,[
  {id:'project',module:'projects',href:'/Asteria%20Industries/projects/a1111111-1111-4111-8111-111111111111?view=cockpit'},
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
 assert.match(page,/projectSource\?pulseProjectContextLinks\(orgId,projectSource\.projectId,modules,intent\?\.id\):\[\]/);
 assert.match(page,/link\.id==='finance'\?copy\.openProjectFinance:link\.id==='collections'\?copy\.openProjectCollection:link\.id==='quality'\?copy\.openProjectQuality:copy\.openProject/);
 assert.match(page,/projectContext:'Routes contextualisées autorisées'/);
 assert.match(page,/projectContext:'Authorized contextual routes'/);
 const contextual=page.slice(page.indexOf('const projectContextLinks='),page.indexOf('const checkEngine='));
 assert.doesNotMatch(contextual,/analyzePulseProject|P6ONE_PULSE_LOCAL|fetch\(/);
});

test('launch reads the exact dossier after F5 and a return can open only that same resolved project and a valid view',()=>{
 const id=project.toLowerCase();
 const url=new URL(pulseProjectLaunchHref('Asteria Industries',project,'planning')??'', 'http://localhost');
 assert.equal(url.pathname,'/Asteria%20Industries/documents/automatisations');
 assert.deepEqual(Object.fromEntries(url.searchParams),{
  assistant_domain:'project',assistant_intent:'project-summary',assistant_project:id,
  assistant_project_read:'open',assistant_project_origin:id,assistant_project_view:'planning',
 });
 assert.equal(pulseProjectReturnHref('Asteria Industries',id,project,'planning'),'/Asteria%20Industries/projects/'+id+'?view=planning');
 assert.equal(pulseProjectReturnHref('Asteria Industries',id,'11111111-1111-4111-8111-111111111112','planning'),null);
 assert.equal(pulseProjectReturnHref('Asteria Industries',id,project,'../admin'),null);
 assert.equal(pulseProjectLaunchHref('Asteria Industries','bad','planning'),null);
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/const originHref=projectSource&&modules\.includes\('projects'\)/);
 assert.match(page,/originHref&&<Link href=\{originHref\}/);
});
