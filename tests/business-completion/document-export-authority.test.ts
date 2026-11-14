import {documentCataloguePath,documentCatalogueProjection,documentCatalogueStatus,documentCatalogueTone,documentCategoryLabel,documentPhaseLabel,documentStatusLabel,documentVersionRequestPath,documentVersionView,documentVersionReadProjection,documentReviewProjection} from '../../src/lib/business/documentReferences.ts';
import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {documentExportAuthority,documentReadAuthority} from '../../src/lib/business/documentExportAuthority.ts';
import {authorizeP6Export,authorizeP6Copy,requestDocumentExportAuthority,requestDocumentReadAuthority} from '../../src/lib/p6-ui/exportAuthorization.ts';
const readable={tenants:[{id:'tenant-a',slug:'qa-a'}],allowedModules:['documents']};
test('session, tenant and canonical READ precede any export decision',async()=>{
 for(const context of [null,{...readable,tenants:[{id:'tenant-b',slug:'qa-b'}]},{...readable,allowedModules:['projects']}]){
  let calls=0;await assert.rejects(documentExportAuthority('qa-a',{context:async()=>context,decide:async()=>{calls++;return {data:true,error:null};}}));assert.equal(calls,0);
 }
});
test('READ without EXPORT remains readable and does not authorize serialization',async()=>{
 const decision=await documentExportAuthority('qa-a',{context:async()=>readable,decide:async id=>{assert.equal(id,'tenant-a');return {data:false,error:null};}});
 assert.deepEqual(decision,{canRead:true,canExport:false});let actions=0;
 await assert.rejects(async()=>{await authorizeP6Export({allowed:decision.canExport,authorize:async()=>{actions++;}});actions++;},/non autorisé/);assert.equal(actions,0);
});
test('fresh export authority is rechecked and a revocation prevents the next action',async()=>{
 let allowed=true,decisions=0,actions=0;
 const deps={context:async()=>readable,decide:async()=>{decisions++;return {data:allowed,error:null};}};
 const policy={allowed:true,authorize:async()=>{const result=await documentExportAuthority('qa-a',deps);if(!result.canExport)throw Error('Export refusé');}};
 await authorizeP6Export(policy);actions++;allowed=false;
 await assert.rejects(async()=>{await authorizeP6Export(policy);actions++;},/refusé/);assert.equal(actions,1);assert.equal(decisions,2);
});
test('authority backend errors are not an export permission or an empty success',async()=>{
 await assert.rejects(documentExportAuthority('qa-a',{context:async()=>readable,decide:async()=>({data:true,error:Error('offline')})}),/UNAVAILABLE/);
 await assert.rejects(authorizeP6Export({allowed:true,authorize:async()=>{throw Error('unavailable');}}),/unavailable/);
});
test('client checks use no-store, same-origin and the requested canonical organization each time',async()=>{
 const calls:{url:string;init:RequestInit|undefined}[]=[];
 const request:typeof fetch=async(input,init)=>{calls.push({url:String(input),init});return new Response(JSON.stringify({canRead:true,canExport:true}),{status:200});};
 assert.equal(await requestDocumentExportAuthority('qa a',request,true),true);
 assert.equal(await requestDocumentExportAuthority('qa-b',request,true),true);
 assert.ok(calls[0].url.includes('qa%20a'));assert.ok(calls[1].url.includes('qa-b'));
 for(const c of calls){assert.ok(c.url.endsWith('?action=export'));assert.equal(c.init?.cache,'no-store');assert.equal(c.init?.credentials,'same-origin');}
});
test('denied, unavailable and malformed responses never authorize an export',async()=>{
 for(const response of [new Response('{}',{status:403}),new Response('{}',{status:503}),new Response(JSON.stringify({canRead:true,canExport:'true'})),new Response(JSON.stringify({canRead:false,canExport:true}))])await assert.rejects(requestDocumentExportAuthority('qa-a',async()=>response,true));
 assert.equal(await requestDocumentExportAuthority('qa-a',async()=>new Response(JSON.stringify({canRead:true,canExport:false}))),false);
});

test('READ consultation is independent of an EXPORT refusal',async()=>{
 let reads=0,exports=0,copies=0;
 const read=await documentReadAuthority('qa-a',async()=>readable);
 assert.deepEqual(read,{canRead:true,organizationId:'tenant-a'});
 const policy={allowed:false,authorize:async()=>{exports++;},copy:{allowed:true,authorize:async()=>{reads++;await documentReadAuthority('qa-a',async()=>readable);}}};
 await authorizeP6Copy(policy);copies++;
 await assert.rejects(authorizeP6Export(policy),/non autorisé/);
 assert.equal(reads,1);assert.equal(copies,1);assert.equal(exports,0);
});
test('copy checks current READ and refuses revoked or foreign context without rendering',async()=>{
 for(const context of [null,{...readable,allowedModules:[]},{...readable,tenants:[{id:'tenant-b',slug:'qa-b'}]}]){
  let rendered=false;
  await assert.rejects(async()=>{await authorizeP6Copy({allowed:true,authorize:async()=>{},copy:{allowed:true,authorize:async()=>{await documentReadAuthority('qa-a',async()=>context);}}});rendered=true;});
  assert.equal(rendered,false);
 }
});
test('copy retains conservative legacy behavior unless READ policy is explicitly supplied',async()=>{
 await assert.rejects(authorizeP6Copy({allowed:false,authorize:async()=>{}}));
 await assert.rejects(authorizeP6Copy({allowed:true,authorize:async()=>{},copy:{allowed:false,authorize:async()=>{throw Error('not called');}}}));
});
test('READ client request is fresh and does not request an EXPORT decision',async()=>{
 assert.equal(await requestDocumentReadAuthority('qa a',async(input,init)=>{
  assert.equal(input,'/api/organizations/qa%20a/documents/export-authority?action=read');
  assert.equal(init?.cache,'no-store');assert.equal(init?.credentials,'same-origin');
  return new Response(JSON.stringify({canRead:true}));
 }),true);
 for(const response of [new Response('{}',{status:403}),new Response('{}',{status:503}),new Response(JSON.stringify({canRead:'true'}))])await assert.rejects(requestDocumentReadAuthority('qa-a',async()=>response));
});

test('une publication déclarée ne prouve pas la présence du fichier maître',()=>{
 assert.equal(documentCatalogueStatus('published',false),'Publication sans fichier référencé');
 assert.equal(documentCatalogueStatus('published',true),'Publication déclarée');
 assert.equal(documentCatalogueStatus('approved',false),'Approuvé');
 assert.equal(documentCatalogueStatus('draft',true),'Brouillon');
});
test('document statuses, categories and phases expose complete English labels without changing codes',()=>{
 assert.equal(documentCatalogueStatus('published',false,'en'),'Publication without a referenced file');
 assert.equal(documentStatusLabel('review','en'),'In review');
 assert.equal(documentCategoryLabel('procedure','en'),'Procedure');
 assert.equal(documentPhaseLabel('delivery','en'),'Delivery');
 assert.equal(documentStatusLabel('unknown','en'),'Unregistered status');
});
test('shared status badges preserve an explicit localized label while retaining the canonical semantic value',()=>{
 const source=readFileSync('src/components/hr/HrReferenceUi.tsx','utf8');
 assert.match(source,/P6SemanticBadge label=\{label \|\| hrStatusLabel\(status\)\} semanticValue=\{normalized\} tone=/);
});

test('la lecture des versions exclut les métadonnées et les emplacements de fichiers',()=>{
 const data=[{id:'version',version_number:2,status:'ACTIVE',created_at:'2026-11-11T00:00:00Z',metadata:{internal:true},download_url:'private'}];
 assert.deepEqual(documentVersionReadProjection(data),[{id:'version',number:2,status:'ACTIVE',createdAt:'2026-11-11T00:00:00Z'}]);
 assert.throws(()=>documentVersionReadProjection([{...data[0],version_number:null}]),/DOCUMENT_VERSION_SOURCE_INCOMPATIBLE/);
});


test('assistant document review includes only visible in-scope entries and never leaks file metadata',()=>{
 const inReview={id:'doc',organization_id:'org-a',title:'Proof',code:'REF',status:'review',archived_at:null,download_url:'private',owner_name:'Person'};
 assert.deepEqual(documentReviewProjection([
  inReview,{...inReview,id:'wait',status:'pending',owner_name:'  '},
  {...inReview,id:'foreign',organization_id:'org-b'},
  {...inReview,id:'archive',archived_at:'2026-10-01'},
  {...inReview,id:'approved',status:'approved'},
 ],'org-a'),[
  {id:'doc',title:'Proof',code:'REF',status:'review',ownerDeclared:true},
  {id:'wait',title:'Proof',code:'REF',status:'pending',ownerDeclared:false},
 ]);
});


test('document context translates foreign tenants into a refusal instead of a source outage',async()=>{
 await assert.rejects(documentReadAuthority('foreign',async()=>{throw Error('TENANT_DENIED');}),/DOCUMENT_READ_DENIED/);
 await assert.rejects(documentReadAuthority('org-a',async()=>{throw Error('SOURCE_OF_TRUTH_UNAVAILABLE');}),/SOURCE_OF_TRUTH_UNAVAILABLE/);
});


test('catalogue read discloses file presence with allowlisted metadata and excludes foreign and archived rows',()=>{
 const row={id:'id',organization_id:'tenant-a',code:'A',download_url:'https://example.invalid/private',source_reference:'private'};
 const [document]=documentCatalogueProjection([row,{...row,organization_id:'tenant-b'},{...row,archived_at:'2026-11-11'}],'tenant-a');
 assert.equal(document.code,'A');
 assert.equal(document.fileReferenced,true);
 assert.equal('download_url' in document,false);
 assert.equal('source_reference' in document,false);
 assert.equal(documentCatalogueProjection([{...row,download_url:' '}],'tenant-a')[0].fileReferenced,false);
 assert.equal(documentCatalogueProjection([row],'tenant-b').length,0);
});
test('Quality catalogue access uses Quality read without granting GED access',async()=>{
 const quality={...readable,allowedModules:['quality']};
 assert.equal((await documentReadAuthority('qa-a',async()=>quality,'quality')).organizationId,'tenant-a');
 await assert.rejects(documentReadAuthority('qa-a',async()=>quality),/DOCUMENT_READ_DENIED/);
 await assert.rejects(documentReadAuthority('qa-a',async()=>readable,'quality'),/DOCUMENT_READ_DENIED/);
});

test('Quality catalogue does not inherit open copy and export defaults from the shared table',()=>{
 const source=readFileSync('src/components/quality/QualityDocumentsWorkspace.tsx','utf8');
 assert.match(source,/const canExport=canReturnToAudit&&canReadGed&&exportAuthority\.data===true&&!exportAuthority\.isError/);
 assert.match(source,/P6ExportPolicyProvider value=\{\{allowed:canExport,authorize:authorizeDocumentExport\}\}/);
 assert.match(source,/canCopy=\{canExport\} canExport=\{canExport\}/);
 assert.match(source,/await requestDocumentExportAuthority\(orgId,fetch,true\)/);
});

test('a catalogue publication with a missing file is displayed as an exception across views',()=>{
 assert.equal(documentCatalogueTone('published',false),'warning');
 assert.equal(documentCatalogueTone('published',true),'info');
});

test('Quality version history requires both module reads without changing catalogue scope',async()=>{
 const both={...readable,allowedModules:['documents','quality']};
 assert.equal((await documentReadAuthority('qa-a',async()=>both,['documents','quality'])).organizationId,'tenant-a');
 await assert.rejects(documentReadAuthority('qa-a',async()=>readable,['documents','quality']),/DOCUMENT_READ_DENIED/);
 await assert.rejects(documentReadAuthority('qa-a',async()=>({...readable,allowedModules:['quality']}),['documents','quality']),/DOCUMENT_READ_DENIED/);
});
test('version URL retains tenant, document and read view, and rejects an unknown view',()=>{
 assert.equal(documentVersionView(null),'catalogue');
 assert.equal(documentVersionView('quality'),'quality');
 assert.equal(documentVersionView('unscoped'),null);
 assert.equal(documentVersionRequestPath('qa a','doc?','quality'),'/api/organizations/qa%20a/documents/versions?documentId=doc%3F&view=quality');
});
test('canonical GED links preserve tenant and fiche identity without exposing a file URL',()=>{
 assert.equal(documentCataloguePath('nexa conseil','doc?1'),'/nexa%20conseil/documents/bibliotheque?ged_document=doc%3F1');
 assert.equal(documentCataloguePath('orion-freelance'),'/orion-freelance/documents/bibliotheque');
});
