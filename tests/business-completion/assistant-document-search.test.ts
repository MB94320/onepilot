import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {assistantDocumentSearch} from '../../src/lib/business/assistantDocumentSearch.ts';
import {assistantSelection} from '../../src/lib/business/assistantTopics.ts';
import {documentPulseSearchHref} from '../../src/lib/business/documentContextLinks.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const first='f5700000-0000-4000-8000-000000000042';
const second='f5700000-0000-4000-8000-000000000043';

test('Pulse document search projects allowlisted real catalogue metadata only',()=>{
 const result=assistantDocumentSearch([
  {id:first,code:'PROC-42',title:'Procédure qualité',owner_name:'Élodie',status:'review',download_url:'private',description:'secret'},
  {id:second,code:'REF-9',title:'Guide achats',owner_name:'Marc',status:'active'},
  {id:'not-a-uuid',code:'PROC-X',title:'Invalid identity'},
 ],'elodie');
 assert.deepEqual(result,{total:1,rows:[{id:first,code:'PROC-42',title:'Procédure qualité',owner:'Élodie',status:'review'}]});
 assert.equal('download_url' in result.rows[0],false);
 assert.equal('description' in result.rows[0],false);
 assert.throws(()=>assistantDocumentSearch([],''),/DOCUMENT_SEARCH_INVALID/);
});

test('GED find keeps tenant scope and sends the bounded query to the active catalogue',()=>{
 const selection=assistantSelection('ged','ged-find','nexa conseil',['documents'],{assistant_document:'PROC-42'});
 assert.equal(selection.intent?.read,'catalogue');
 assert.deepEqual(selection.links,[{label:'Bibliothèque documentaire',href:'/nexa%20conseil/documents/bibliotheque?ged_q=PROC-42'}]);
});

test('Pulse reads the guarded catalogue on demand and links canonical fiches',()=>{
 const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(source,/queryKey:\['assistant-document-search',tenant\?\.id,requestedDocumentQuery\]/);
 assert.match(source,/enabled:requestedDocumentQuery!==null&&canReadDocuments&&intent\?\.read==='catalogue'/);
 assert.match(source,/requestedDocumentQuery=workspace\.assistant_document_search==='open'&&documentQuery&&!invalidDocumentQuery\?documentQuery:null/);
 assert.match(source,/onChange=\{event=>updateWorkspace\(\{assistant_document:event\.target\.value,assistant_document_search:''\}\)\}/);
 assert.match(source,/updateWorkspace\(\{assistant_document:documentQuery,assistant_document_search:'open'\}\)/);
 assert.match(source,/\/documents\/catalog',\{cache:'no-store',credentials:'same-origin',signal\}/);
 assert.match(source,/assistantDocumentSearch\(result\.rows,requestedDocumentQuery\?\?''\)/);
 assert.match(source,/documentCataloguePath\(orgId,entry\.id,requestedDocumentQuery,'pulse-search'\)/);
 assert.match(source,/documentStatusLabel\(entry\.status,locale\)/);
 assert.match(source,/entry\.owner\?\?copy\.unassigned/);
 for(const label of ['Rechercher dans le catalogue','Aucune fiche accessible ne correspond à cette recherche.','Search catalogue','No accessible record matches this search.'])assert.ok(source.includes(label),label);
});

test('a submitted search survives a fresh URL read and editing clears the trigger',()=>{
 const defaults={assistant_document:'',assistant_document_search:''};
 const returnParams=new URL(documentPulseSearchHref('orion-freelance','PROC-42'),'http://localhost').searchParams;
 assert.deepEqual(readWorkspaceQuery(returnParams,defaults),{assistant_document:'PROC-42',assistant_document_search:'open'});
 const edited=new URLSearchParams(mergeWorkspaceQuery(returnParams,defaults,{assistant_document:'PROC-43',assistant_document_search:''}));
 assert.deepEqual(readWorkspaceQuery(edited,defaults),{assistant_document:'PROC-43',assistant_document_search:''});
 assert.equal(edited.get('assistant_intent'),'ged-find');
});
