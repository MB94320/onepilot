import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pulseDocumentSourceState,pulseRequestedDocumentRead} from '../../src/lib/business/assistantPreparationContext.ts';

const ready={ambiguous:false,tenantMatches:true,loading:false,switching:false,error:false,documentsAllowed:true};

test('Pulse exposes a GED source only from a fresh stable authorized tenant context',()=>{
 assert.equal(pulseDocumentSourceState(ready),'ready');
 assert.equal(pulseDocumentSourceState({...ready,loading:true}),'loading');
 assert.equal(pulseDocumentSourceState({...ready,switching:true}),'loading');
 assert.equal(pulseDocumentSourceState({...ready,error:true}),'unavailable');
 assert.equal(pulseDocumentSourceState({...ready,tenantMatches:false}),'unavailable');
 assert.equal(pulseDocumentSourceState({...ready,documentsAllowed:false}),'forbidden');
 assert.equal(pulseDocumentSourceState({...ready,ambiguous:true}),'ambiguous');
 assert.equal(pulseRequestedDocumentRead('ged','ged-find'),'catalogue');
 assert.equal(pulseRequestedDocumentRead('ged','ged-review'),'review');
 assert.equal(pulseRequestedDocumentRead('ged','quality-audit'),null);
 assert.equal(pulseRequestedDocumentRead('quality','ged-review'),null);
});

test('catalogue and review reads ignore cached data outside the current route tenant and explain the state in FR and EN',()=>{
 const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(source,/const tenant=active&&\(active\.slug===orgId\|\|active\.id===orgId\)\?active:null/);
 assert.match(source,/const documentSourceState=pulseDocumentSourceState\(\{ambiguous:ambiguousContext,tenantMatches:Boolean\(tenant\),loading:tenantLoading,/);
 assert.match(source,/const canReadDocuments=documentSourceState==='ready'/);
 assert.match(source,/const requestedDocumentRead=pulseRequestedDocumentRead\(workspace\.assistant_domain,workspace\.assistant_intent\)/);
 assert.match(source,/const documentSearchSource=canReadDocuments&&documentSearch\.isSuccess&&!documentSearch\.isFetching&&!documentSearch\.isPlaceholderData/);
 assert.match(source,/const entries=reviewSelectionReady\?review\.data\?\?\[\]:\[\]/);
 assert.match(source,/enabled:requestedDocumentQuery!==null&&canReadDocuments&&intent\?\.read==='catalogue'/);
 assert.match(source,/enabled:reviewOpen&&canReadDocuments/);
 assert.match(source,/requestedDocumentRead&&documentSourceState!=='ready'&&documentSourceState!=='ambiguous'/);
 assert.match(source,/documentSearchSource\.total===0\?copy\.searchEmpty:copy\.searchCount\(documentSearchSource\.total\)/);
 for(const text of [
  'Aucune source GED en cache n’est utilisée.',
  'No cached GED source is used.',
  'Le module GED n’est pas autorisé dans ce périmètre.',
  'The GED module is not authorized in this scope.',
 ])assert.ok(source.includes(text),text);
});
