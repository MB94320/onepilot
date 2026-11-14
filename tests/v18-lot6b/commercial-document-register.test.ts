import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commercialDocumentRegisterQuery,readCommercialDocumentRegister,type CommercialDocumentRow} from '../../src/lib/business/commercialDocumentRegister.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

function row(index:number,fields:Partial<CommercialDocumentRow>={}):CommercialDocumentRow {
 return {id:String(index),document_type:'order',reference:`ORDER-2026-${index}`,title:'Ligne Atlas',third_party_id:'party',opportunity_id:null,
  amount:400,issued_on:'2026-11-12',valid_until:null,status:'ACTIVE',client_accepted_at:null,canWrite:false,canAccept:false,...fields};
}

test('the order search covers all authorized RPC pages, including older references, without counting quotes',async()=>{
 const all=Array.from({length:123},(_,index)=>row(index,{document_type:'quote',title:'Préparation ligne'}));
 all[2]=row(2,{document_type:'contract',title:'Préparation ligne',canWrite:true});
 all[65]=row(65,{title:'Préparation ligne'});
 all[122]=row(122,{reference:'ORDER-2026-000003'});
 const offsets:number[]=[];
 const read=async(offset:number)=>{offsets.push(offset);return {documents:all.slice(offset,offset+50),documentsTotal:all.length};};
 const find=async(params:string)=>readCommercialDocumentRegister(read,commercialDocumentRegisterQuery(new URLSearchParams(params),0));
 assert.deepEqual(await find('documentSearch=order-2026-000003'),{documents:[all[122]],total:1});
 assert.deepEqual(offsets,[0,50,100]);
 assert.deepEqual(await find('documentSearch=PREPARATION'),{documents:[all[2],all[65]],total:2});
 assert.deepEqual(await find('documentSearch=preparation&documentKind=contract'),{documents:[all[2]],total:1});
 assert.deepEqual(await find('documentSearch=preparation&documentKind=order'),{documents:[all[65]],total:1});
});

test('quote search finds an older quote and excludes matching orders and contracts',async()=>{
 const all=Array.from({length:104},(_,index)=>row(index));
 all[4]=row(4,{document_type:'contract',title:'Offre validée'});
 all[98]=row(98,{document_type:'quote',title:'Offre validée',canAccept:true});
 const offsets:number[]=[];
 const query=commercialDocumentRegisterQuery(new URLSearchParams('documentSearch=OFFRE VALIDEE'),0,'quotes');
 const found=await readCommercialDocumentRegister(async offset=>{
  offsets.push(offset);
  return {documents:all.slice(offset,offset+50),documentsTotal:all.length};
 },query);
 assert.deepEqual(found,{documents:[all[98]],total:1});
 assert.deepEqual(offsets,[0,50,100]);
 assert.throws(()=>commercialDocumentRegisterQuery(new URLSearchParams('documentKind=all'),0,'quotes'),/VALIDATION_ERROR/);
 assert.throws(()=>commercialDocumentRegisterQuery(new URLSearchParams('documentKind=order'),0,'quotes'),/VALIDATION_ERROR/);
});

test('search applies before pagination and total includes exactly the matching authorized rows',async()=>{
 const all=Array.from({length:131},(_,index)=>row(index,{document_type:index%2===0?'order':'contract',canWrite:index%3===0}));
 const result=await readCommercialDocumentRegister(async offset=>({documents:all.slice(offset,offset+50),documentsTotal:all.length}),
  commercialDocumentRegisterQuery(new URLSearchParams('documentSearch=atlas&documentKind=order'),50));
 const matching=all.filter(document=>document.document_type==='order');
 assert.equal(result.total,66);
 assert.deepEqual(result.documents,matching.slice(50));
 assert.equal(result.documents[1].canWrite,matching[51].canWrite);
});

test('the register propagates access denial and refuses inconsistent pages, invalid filters and duplicates',async()=>{
 const filters=commercialDocumentRegisterQuery(new URLSearchParams(),0);
 await assert.rejects(readCommercialDocumentRegister(async()=>{throw Error('TENANT_DENIED');},filters),/TENANT_DENIED/);
 const initial=Array.from({length:50},(_,index)=>row(index));
 await assert.rejects(readCommercialDocumentRegister(async offset=>offset?{documents:[],documentsTotal:50}:{documents:initial,documentsTotal:51},filters),/DOCUMENT_REGISTER_UNAVAILABLE/);
 await assert.rejects(readCommercialDocumentRegister(async offset=>offset?{documents:[initial[0]],documentsTotal:51}:{documents:initial,documentsTotal:51},filters),/DOCUMENT_REGISTER_UNAVAILABLE/);
 assert.throws(()=>commercialDocumentRegisterQuery(new URLSearchParams('documentKind=quote'),0),/VALIDATION_ERROR/);
 assert.throws(()=>commercialDocumentRegisterQuery(new URLSearchParams('documentSearch='+'x'.repeat(121)),0),/VALIDATION_ERROR/);
 assert.throws(()=>commercialDocumentRegisterQuery(new URLSearchParams(),3),/VALIDATION_ERROR/);
});

test('an aborted read schedules no subsequent RPC batch and cannot return a partial total',async()=>{
 const controller=new AbortController();
 const offsets:number[]=[];
 const all=Array.from({length:351},(_,index)=>row(index));
 const read=async(offset:number)=>{
  offsets.push(offset);
  if(offset===200)controller.abort(Error('Recherche remplacée'));
  return {documents:all.slice(offset,offset+50),documentsTotal:all.length};
 };
 await assert.rejects(readCommercialDocumentRegister(read,commercialDocumentRegisterQuery(new URLSearchParams(),0),controller.signal),/Recherche remplacée/);
 assert.deepEqual(offsets,[0,50,100,150,200]);
});

test('orders use the tenant-authorized RPC and retain URL search, page and sheet context independently',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/business/route.ts','utf8');
 const ui=readFileSync('src/components/p6/P6CommercialDocuments.tsx','utf8');
 const rpc=readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql','utf8');
 assert.ok(route.indexOf('ctx.allowedModules.includes(moduleKey)')<route.indexOf('readCommercialDocumentRegister(async'));
 assert.match(route,/\(register!=='orders'&&register!=='quotes'\)\|\|moduleKey!=='commerce'\|\|ids.some\(Boolean\)/);
 assert.match(route,/commercialDocumentRegisterQuery\(searchParams,offset,register\)/);
 assert.match(ui,/registerType=orderRegister\?'orders':requested==='quote'\?'quotes':null/);
 assert.match(route,/db.rpc\('p6_business_read' as never,\{p_tenant:tenant.id,p_module:moduleKey,p_offset:pageOffset\} as never\)\.abortSignal\(signal\)/);
 assert.match(rpc,/FROM public.commercial_documents c WHERE c.organization_id=p_tenant ORDER BY c.created_at DESC,c.id LIMIT 50 OFFSET p_offset/);
 assert.match(ui,/documentSearch:value.slice\(0,commercialDocumentSearchLimit\),documentOffset:''/);
 assert.match(ui,/searchControl=\{searchControl\} serverPagination=\{pagination\}/);
 assert.match(ui,/updateContext\(\{orderSheetId:'',orderVersionId:'',orderVersionOffset:''\}\)/);
 assert.match(ui,/legend=\{registerType\?copy\.fullSearch:copy\.localSearch\}/);
 assert.match(readFileSync('src/components/p6/p6CommercialDocumentsCopy.ts','utf8'),/Référence ou titre sur tout le registre autorisé/);
});

test('opening and closing a sheet round-trips its ID without replacing the register context',()=>{
 const id='47ddaced-6b0d-4245-b616-fa49b0bafa8f';
 const defaults={orderSheetId:'',costingQuoteId:''};
 const original=new URLSearchParams('documentSearch=ORDER-2026-000003&documentKind=order&documentOffset=50');
 const reopened=new URLSearchParams(mergeWorkspaceQuery(original,defaults,{orderSheetId:id}));
 assert.equal(readWorkspaceQuery(reopened,defaults).orderSheetId,id);
 assert.equal(mergeWorkspaceQuery(reopened,defaults,{orderSheetId:''}),original.toString());
 const ui=readFileSync('src/components/p6/P6CommercialDocuments.tsx','utf8');
 assert.match(ui,/openOrderSheet=\(orderSheetId:string\)=>updateContext\(\{orderSheetId,orderVersionId:'',orderVersionOffset:''\}\)/);
 assert.match(ui,/onSelect:\(\)=>openOrderSheet\(row.id\)/);
 assert.match(ui,/linkedQuoteId&&<P6CostingSheet key=\{linkedQuoteId\}/);
 assert.match(ui,/new Set\(visible.map\(r=>r.status\)\)/);
});
