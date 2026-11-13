import assert from 'node:assert/strict';
import {existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import {assistantDomains,assistantSelection,assistantWorkspaceDefaults} from '../../src/lib/business/assistantTopics.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

test('the cascade only opens existing routes in the active organisation',()=>{
 assert.equal(assistantDomains.length,9);
 const modules=['commerce','projects','quality','resources','finance','pilotage','documents','admin'];
 for(const domain of assistantDomains){
  for(const intent of domain.intents){
   const result=assistantSelection(domain.id,intent.id,'qa a',modules);
   assert.equal(result.intent?.id,intent.id);
   assert.ok(result.links.length>0);
   for(const link of result.links){
    assert.ok(link.href.startsWith('/qa%20a/'));
    const target=new URL(link.href,'http://localhost').pathname.slice('/qa%20a/'.length);
    const protectedRoot=join(process.cwd(),'src/app/[orgId]/(protected)');
    assert.ok(existsSync(join(protectedRoot,target,'page.tsx'))||readdirSync(protectedRoot).some(dir=>dir.startsWith('(')&&existsSync(join(protectedRoot,dir,target,'page.tsx'))),target);
   }
  }
 }
});

test('the cascade filters domains and links, and rejects a mismatched intention',()=>{
 const denied=assistantSelection('admin','admin-access','qa-a',['documents','projects']);
 assert.equal(denied.domain,undefined);
 assert.equal(denied.intent,undefined);
 assert.deepEqual(denied.links,[]);
 const mismatch=assistantSelection('project','ged-review','qa-a',['projects','documents']);
 assert.equal(mismatch.intent,undefined);
 assert.deepEqual(mismatch.links,[]);
 const allowed=assistantSelection('project','project-report','qa-a',['projects','documents']);
 assert.deepEqual(allowed.links.map(item=>item.href),['/qa-a/projects','/qa-a/documents/bibliotheque']);
 assert.equal(assistantSelection('project','project-summary','',['projects']).domains.length,0);
});

test('Project deep links hydrate the same selected intent without authorising other domains',()=>{
 const scope=readWorkspaceQuery(new URLSearchParams('assistant_domain=project&assistant_intent=project-summary&assistant_project=AST-IND-2604'),assistantWorkspaceDefaults);
 assert.equal(scope.assistant_project,'AST-IND-2604');
 assert.equal(assistantSelection(scope.assistant_domain,scope.assistant_intent,'asteria-industries',['projects','documents']).intent?.read,'project');
 assert.equal(assistantSelection(scope.assistant_domain,scope.assistant_intent,'asteria-industries',['documents']).intent,undefined);
});

test('the RH context keeps supported resource filters and the absence period on the canonical pages',()=>{
 const employeeId='c2900000-0000-4000-8000-000000000019';
 const workspace=readWorkspaceQuery(new URLSearchParams({
  assistant_domain:'hr',assistant_intent:'hr-absence',assistant_resource:employeeId,
  assistant_absence_from:'2026-11-01',assistant_absence_to:'2026-11-30',
 }),assistantWorkspaceDefaults);
 const selection=assistantSelection(workspace.assistant_domain,workspace.assistant_intent,'qa-rh-a',['resources','documents'],workspace);
 assert.equal(selection.resource,employeeId);
 assert.equal(selection.invalidAbsencePeriod,false);
 assert.deepEqual(selection.links.map(link=>link.href),[
  '/qa-rh-a/rh/absences?resource='+employeeId+'&absence_from=2026-11-01&absence_to=2026-11-30',
  '/qa-rh-a/rh/temps-activites?resource='+employeeId,
 ]);
 const staffing=assistantSelection('hr','hr-capacity','qa-rh-a',['resources','documents'],workspace);
 assert.ok(staffing.links.some(link=>link.href==='/qa-rh-a/rh/charge?charge_view=employees&charge_resource='+employeeId));
 const skills=assistantSelection('skills','skill-gaps','qa-rh-a',['resources','documents'],workspace);
 assert.ok(skills.links.some(link=>link.href==='/qa-rh-a/rh/competences?resource='+employeeId));
});

test('invalid RH context does not turn a targeted request into an unfiltered RH link',()=>{
 const denied=assistantSelection('hr','hr-absence','qa-rh-a',['documents'],{assistant_resource:'invalid'});
 assert.equal(denied.intent,undefined);
 assert.deepEqual(denied.links,[]);
 const invalidResource=assistantSelection('hr','hr-absence','qa-rh-a',['resources','documents'],{assistant_resource:'invalid'});
 assert.equal(invalidResource.invalidResource,true);
 assert.deepEqual(invalidResource.links,[]);
 for(const context of [
  {assistant_absence_from:'2026-11-31'},
  {assistant_absence_from:'2026-11-30',assistant_absence_to:'2026-11-01'},
 ]){
  const result=assistantSelection('hr','hr-absence','qa-rh-a',['resources','documents'],context);
  assert.equal(result.invalidAbsencePeriod,true);
  assert.deepEqual(result.links.map(link=>link.href),['/qa-rh-a/rh/temps-activites']);
 }
});

test('GED find forwards a bounded document query to the real catalogue filter',()=>{
 const workspace=readWorkspaceQuery(new URLSearchParams({
  assistant_domain:'ged',assistant_intent:'ged-find',assistant_document:'  PROC-42 owner  ',
 }),assistantWorkspaceDefaults);
 const selection=assistantSelection('ged','ged-find','asteria',['documents'],workspace);
 assert.equal(selection.documentQuery,'PROC-42 owner');
 assert.equal(selection.invalidDocumentQuery,false);
 assert.deepEqual(selection.links,[{
  label:'Bibliothèque documentaire',href:'/asteria/documents/bibliotheque?ged_q=PROC-42+owner',
 }]);
 const invalid=assistantSelection('ged','ged-find','asteria',['documents'],{assistant_document:'x'.repeat(121)});
 assert.equal(invalid.invalidDocumentQuery,true);
 assert.deepEqual(invalid.links,[]);
 assert.deepEqual(invalid.missingSources.map(source=>source.reason),['context']);
});
