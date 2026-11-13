import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {assistantSelection} from '../../src/lib/business/assistantTopics.ts';

test('cross-module intentions expose partial governed coverage without forbidden links',()=>{
 const selection=assistantSelection('commerce','commercial-review','asteria',['commerce']);
 assert.equal(selection.sourceCoverage,'partial');
 assert.deepEqual(selection.links.map(link=>link.href),[
  '/asteria/commerce/workflow','/asteria/commerce/previsions',
 ]);
 assert.deepEqual(selection.missingSources,[{
  id:'reports',label:'Rapports Pilotage',module:'pilotage',reason:'module',
 }]);
 assert.ok(selection.links.every(link=>!link.href.includes('/pilotage/')));
});

test('GED intentions retain complete coverage on the governed tenant route',()=>{
 const selection=assistantSelection('ged','ged-review','nexa',['documents']);
 assert.equal(selection.sourceCoverage,'complete');
 assert.deepEqual(selection.missingSources,[]);
 assert.deepEqual(selection.links,[{
  label:'Bibliothèque documentaire',href:'/nexa/documents/bibliotheque?ged_view=review',
 }]);
 const find=assistantSelection('ged','ged-find','nexa',['documents']);
 assert.deepEqual(find.links,[{
  label:'Bibliothèque documentaire',href:'/nexa/documents/bibliotheque',
 }]);
});

test('Pulse review entries use the canonical catalogue fiche within the review workflow',()=>{
 const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(source,/documentReviewFromPulseHref\(orgId,entry\.id\)/);
 assert.doesNotMatch(source,/documents\/bibliotheque\?ged_document='\+encodeURIComponent\(entry\.id\)/);
});

test('invalid RH context distinguishes unavailable context from denied modules',()=>{
 const selection=assistantSelection('hr','hr-absence','orion',['resources'],{
  assistant_resource:'invalid',
 });
 assert.equal(selection.sourceCoverage,'unavailable');
 assert.deepEqual(selection.links,[]);
 assert.deepEqual(selection.missingSources.map(source=>source.reason),['context','context']);
});

test('Pulse preparation renders governed coverage and does not invoke inference for source discovery',()=>{
 const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(source,/Couverture des routes sources/);
 assert.match(source,/Routes sources non utilisables par P6ONE Pulse/);
 assert.match(source,/La disponibilité et la complétude sont vérifiées à la lecture/);
 assert.match(source,/La lecture détaillée intervient dans les sections Sources ci-dessous/);
 assert.match(source,/Aucune analyse ne sera présentée comme complète/);
 assert.doesNotMatch(source,/generateText|streamText|useChat|OPENAI_API_KEY|ANTHROPIC_API_KEY/);
});

test('Pulse preparation localizes visible controls without translating technical scope values',()=>{
 const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(source,/useP6SelectorLanguage/);
 for(const label of [
  'Request preparation','Choose a domain','Question or intent','Source route coverage',
  'Authorized business source routes','Authorization and context only',
  'Source routes P6ONE Pulse cannot use for this intent:','module not authorized',
  'Availability and completeness are checked when reading','Source details are read in the sections below.',
  'No analysis will be presented as complete while these routes remain unavailable.',
  'Reading Project sources…','No accessible record is under review or pending.',
  'Document search','Reference, title or owner',
 ])assert.ok(source.includes(label),label);
 assert.match(source,/value=\{domain\?\.id\?\?''\}/);
 assert.match(source,/value=\{intent\?\.id\?\?''\}/);
 assert.match(source,/assistant_domain:event\.target\.value/);
 assert.match(source,/assistant_intent:event\.target\.value/);
 assert.match(source,/assistant_document:event\.target\.value/);
 assert.match(source,/queryKey:\['assistant-project-facts',tenant\?\.id,requestedProject\]/);
 assert.match(source,/queryKey:\['assistant-document-review',tenant\?\.id\]/);
 assert.match(source,/credentials:'same-origin'/);
 assert.doesNotMatch(source,/generateText|streamText|useChat|OPENAI_API_KEY|ANTHROPIC_API_KEY/);
});
