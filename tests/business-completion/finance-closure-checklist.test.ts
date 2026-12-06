import assert from 'node:assert/strict';
import {test} from 'node:test';
import {closureEvidenceDocumentId,parseClosureChecklist} from '../../src/lib/finance/closureChecklist.ts';

const documentId='00000000-0000-0000-0000-000000000051';
const versionId='00000000-0000-0000-0000-000000000061';
const control={key:'fae',status:'in_review',assignment:'self',dueDate:'2026-04-04',
 comment:'Pièce à compléter',action:'Rapprocher le bon',hasProof:true,proof:{documentId,versionId}};
const state={revision:2,canWrite:true,controls:[control]};

test('decodes an exact GED version or a masked proof without losing the control state',()=>{
 assert.deepEqual(parseClosureChecklist(state),state);
 const hidden={...control,proof:null};
 assert.deepEqual(parseClosureChecklist({...state,controls:[hidden]}),{...state,controls:[hidden]});
 assert.throws(()=>parseClosureChecklist({...state,controls:[control,control]}));
 assert.throws(()=>parseClosureChecklist({...state,controls:[{...control,hasProof:false}]}));
 assert.throws(()=>parseClosureChecklist({...state,revision:null}));
});

test('accepts a canonical GED link in the same tenant and rejects ambiguous or mismatched links',()=>{
 const path='/orion-freelance/documents/bibliotheque?ged_document='+documentId;
 assert.equal(closureEvidenceDocumentId(path,'orion-freelance'),documentId);
 assert.equal(closureEvidenceDocumentId(documentId,'orion-freelance'),documentId);
 assert.equal(closureEvidenceDocumentId(path,'nexa-conseil'),null);
 assert.equal(closureEvidenceDocumentId(path+'&ged_document='+versionId,'orion-freelance'),null);
});
