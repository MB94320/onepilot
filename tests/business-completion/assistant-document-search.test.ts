import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {assistantDocumentPage,assistantDocumentPageSize,assistantDocumentSearch,assistantDocumentSourceSelection} from '../../src/lib/business/assistantDocumentSearch.ts';
import {assistantSelection} from '../../src/lib/business/assistantTopics.ts';
import {documentPulseSearchHref,readDocumentPulseReturn} from '../../src/lib/business/documentContextLinks.ts';
import {documentCataloguePath,normalizeDocumentSearchPage} from '../../src/lib/business/documentReferences.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const first='f5700000-0000-4000-8000-000000000042';
const second='f5700000-0000-4000-8000-000000000043';

test('Pulse document search projects allowlisted real catalogue metadata only',()=>{
 const result=assistantDocumentSearch([
  {id:first,code:'PROC-42',title:'Procédure qualité',owner_name:'Élodie',status:'review',download_url:'private',description:'secret'},
  {id:second,code:'REF-9',title:'Guide achats',owner_name:'Marc',status:'active'},
  {id:'not-a-uuid',code:'PROC-X',title:'Invalid identity'},
 ],'elodie');
 assert.deepEqual(result,{total:1,detachedSource:null,rows:[{id:first,code:'PROC-42',title:'Procédure qualité',owner:'Élodie',status:'review'}]});
 assert.equal('download_url' in result.rows[0],false);
 assert.equal('description' in result.rows[0],false);
 assert.throws(()=>assistantDocumentSearch([],''),/DOCUMENT_SEARCH_INVALID/);
});

test('a GED source cursor reconciles one exact authorized record even when its searchable label changed',()=>{
 const source='b7e00000-0000-4000-8000-000000000003';
 const row={id:source,code:'ORI-DOC-BRAND',title:'Guide de marque Azur',owner_name:'Camille Roussel',status:'draft'};
 const matching=assistantDocumentSearch([row],'ORI-DOC-BRAND',source);
 assert.deepEqual(matching.rows.map(item=>item.id),[source]);
 assert.equal(matching.detachedSource,null);
 const renamed=assistantDocumentSearch([{...row,download_url:'private'}, {id:first,code:'OLD-42',title:'Ancienne référence de marque'}],
  'Ancienne référence de marque',source);
 assert.equal(renamed.total,1);
 assert.deepEqual(renamed.rows.map(item=>item.id),[first]);
 assert.deepEqual(renamed.detachedSource,{id:source,code:row.code,title:row.title,owner:row.owner_name,status:row.status});
 assert.equal(assistantDocumentSearch([row],'Ancienne référence de marque','not-a-uuid').detachedSource,null);
 const ambiguous=assistantDocumentSearch([row,{...row,title:'Doublon incohérent'}],'ORI-DOC-BRAND',source);
 assert.equal(ambiguous.total,0);
 assert.equal(ambiguous.detachedSource,null);
});

test('Pulse retains only one exact document from the fresh authorized search as a local source',()=>{
 const rows=assistantDocumentSearch([
  {id:first,code:'PROC-42',title:'Procédure qualité',owner_name:'Élodie',status:'review',download_url:'private'},
  {id:second,code:'PROC-43',title:'Procédure achats',owner_name:'Marc',status:'active'},
 ],'proc').rows;
 assert.deepEqual(assistantDocumentSourceSelection(rows,second),{
  assistant_search_document:second,assistant_search_version:'',
 });
 assert.equal(assistantDocumentSourceSelection(rows,'not-a-document'),null);
 assert.equal(assistantDocumentSourceSelection(rows,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),null);
 assert.equal(assistantDocumentSourceSelection([...rows,rows[0]],first),null);
});

test('GED find keeps tenant scope and sends the bounded query to the active catalogue',()=>{
 const selection=assistantSelection('ged','ged-find','nexa conseil',['documents'],{assistant_document:'PROC-42'});
 assert.equal(selection.intent?.read,'catalogue');
 assert.deepEqual(selection.links,[{label:'Bibliothèque documentaire',href:'/nexa%20conseil/documents/bibliotheque?ged_q=PROC-42'}]);
});

test('Pulse reads the guarded catalogue on demand and links canonical fiches',()=>{
 const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(source,/queryKey:\['assistant-document-search',tenant\?\.id,requestedDocumentQuery,workspace\.assistant_search_document\]/);
 assert.match(source,/enabled:requestedDocumentQuery!==null&&canReadDocuments&&intent\?\.read==='catalogue'/);
 assert.match(source,/requestedDocumentQuery=workspace\.assistant_document_search==='open'&&documentQuery&&!invalidDocumentQuery\?documentQuery:null/);
 assert.match(source,/onChange=\{event=>updateWorkspace\(\{assistant_document:event\.target\.value,assistant_document_search:'',assistant_document_page:'',assistant_search_document:'',assistant_search_version:''\}\)\}/);
 assert.match(source,/updateWorkspace\(\{assistant_document:documentQuery,assistant_document_search:'open',assistant_document_page:'',assistant_search_document:'',assistant_search_version:''\}\)/);
 assert.match(source,/\/documents\/catalog',\{cache:'no-store',credentials:'same-origin',signal\}/);
 assert.match(source,/assistantDocumentSearch\(result\.rows,requestedDocumentQuery\?\?'',workspace\.assistant_search_document\)/);
 assert.match(source,/assistantDocumentSourceSelection\(documentSearchSource\?\.rows\?\?\[\],documentId\)/);
 assert.match(source,/updateWorkspace\(selection\)/);
 assert.match(source,/documentCataloguePath\(orgId,entry\.id,requestedDocumentQuery,'pulse-search',documentPage\+1\)/);
 assert.match(source,/documentStatusLabel\(entry\.status,locale\)/);
 assert.match(source,/entry\.owner\?\?copy\.unassigned/);
 for(const label of ['Rechercher dans le catalogue','Aucune fiche accessible ne correspond à cette recherche.','Utiliser comme source','Le contenu du fichier n’est ni lu ni analysé.',
  'Search catalogue','No accessible record matches this search.','Use as source','The file contents are neither read nor analyzed.'])assert.ok(source.includes(label),label);
});

test('a submitted search survives a fresh URL read and editing clears the trigger',()=>{
 const defaults={assistant_document:'',assistant_document_search:''};
 const returnParams=new URL(documentPulseSearchHref('orion-freelance','PROC-42'),'http://localhost').searchParams;
 assert.deepEqual(readWorkspaceQuery(returnParams,defaults),{assistant_document:'PROC-42',assistant_document_search:'open'});
 const edited=new URLSearchParams(mergeWorkspaceQuery(returnParams,defaults,{assistant_document:'PROC-43',assistant_document_search:''}));
 assert.deepEqual(readWorkspaceQuery(edited,defaults),{assistant_document:'PROC-43',assistant_document_search:''});
 assert.equal(edited.get('assistant_intent'),'ged-find');
});


test('Pulse exposes catalogue matches beyond the first page and rejects control characters',()=>{
 const rows=Array.from({length:43},(_,i)=>({
  id:'f5700000-0000-4000-8000-'+String(i+1).padStart(12,'0'),
  code:'DOC-'+i,title:'Plan de projet',
 }));
 const result=assistantDocumentSearch(rows,'projet');
 assert.equal(result.total,43);
 assert.deepEqual(result.rows.slice(assistantDocumentPageSize*2).map(row=>row.code),['DOC-40','DOC-41','DOC-42']);
 assert.throws(()=>assistantDocumentSearch(rows,'\tprojet'),/DOCUMENT_SEARCH_INVALID/);
});

test('the exact results page survives Pulse to GED, an edited library search and a fresh return',()=>{
 const fiche=new URL(documentCataloguePath('orion-freelance',first,'Projet','pulse-search',3),'http://localhost');
 assert.equal(fiche.searchParams.get('ged_pulse_page'),'3');
 fiche.searchParams.set('ged_q','other filter');
 const returned=new URL(readDocumentPulseReturn('orion-freelance',fiche.searchParams,false)!,'http://localhost');
 assert.equal(returned.pathname,'/orion-freelance/documents/automatisations');
 assert.equal(returned.searchParams.get('assistant_document'),'Projet');
 assert.equal(returned.searchParams.get('assistant_document_page'),'3');
 assert.equal(returned.searchParams.get('assistant_search_document'),first);
 for(const value of ['', '0','-2','2e6','2.5','2000000'])assert.equal(normalizeDocumentSearchPage(value),1);
 fiche.searchParams.append('ged_pulse_page','4');
 assert.equal(readDocumentPulseReturn('orion-freelance',fiche.searchParams,false),null);
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/assistantDocumentPage\(documentSearchSource\?\.rows\?\?\[\],workspace\.assistant_document_page,workspace\.assistant_search_document\)/);
 assert.match(page,/<P6Pagination count=\{documentResultCount\} page=\{documentPage\} pages=\{documentPages\}/);
});

test('a reopened source follows its exact position after fresh results and cannot select duplicates',()=>{
 const rows=Array.from({length:43},(_,i)=>({
  id:'f5700000-0000-4000-8000-'+String(i+1).padStart(12,'0'),code:'DOC-'+i,title:'Plan de projet',
 }));
 const result=assistantDocumentSearch(rows.slice().reverse(),'projet');
 const selection=assistantDocumentPage(result.rows,'3',rows[39].id);
 assert.equal(selection.page,0);
 assert.equal(selection.selected?.id,rows[39].id);
 assert.ok(selection.results.includes(selection.selected!));
 const missing=assistantDocumentPage(result.rows,'3','ffffffff-ffff-ffff-ffff-ffffffffffff');
 assert.equal(missing.page,2);
 assert.equal(missing.selected,null);
 const duplicates=assistantDocumentSearch([...rows,{...rows[39],title:'Other title'}],'projet');
 assert.equal(duplicates.total,42);
 assert.equal(assistantDocumentPage(duplicates.rows,'3',rows[39].id).selected,null);
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/entry\.id===searchSource\?\.id&&<span/);
 assert.match(page,/workspace\.assistant_search_document&&!searchSource&&<P6CoverageNotice/);
 assert.match(page,/const documentSearchSource=canReadDocuments&&documentSearch\.isSuccess&&!documentSearch\.isFetching&&!documentSearch\.isPlaceholderData/);
});
