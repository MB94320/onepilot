import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {
 commerceGeneratedCatalogueReturnHref,commerceGeneratedPulseCatalogueHref,commerceGeneratedPulseHref,
} from '../../src/lib/business/commerceGeneratedDocuments.ts';
import {readDocumentPulseReturn} from '../../src/lib/business/documentContextLinks.ts';

const org='asteria';
const id=(suffix:number)=>`20542402-17a3-43a8-920f-72489ef0e${String(suffix).padStart(3,'0')}`;
const document=id(1),quote=id(2),costing=id(3),order=id(4),orderVersion=id(5);
const record={id:document,module_key:'commerce',category:'lot6b_generated'};

test('a confirmed generated Commerce document enters Pulse as an exact governed GED source',()=>{
 const origin=new URLSearchParams({quoteOrigin:'order',sourceOrderId:order,sourceOrderVersion:orderVersion,sourceOrderOffset:'20'});
 const pulse=commerceGeneratedPulseHref(org,document,' QU-135 ',quote,costing,origin);
 assert.ok(pulse);
 const target=new URL(pulse,'https://example.test');
 assert.equal(target.pathname,`/${org}/documents/automatisations`);
 assert.equal(target.searchParams.get('assistant_domain'),'ged');
 assert.equal(target.searchParams.get('assistant_intent'),'ged-find');
 assert.equal(target.searchParams.get('assistant_document'),'QU-135');
 assert.equal(target.searchParams.get('assistant_document_search'),'open');
 assert.equal(target.searchParams.get('assistant_search_document'),document);
 assert.equal(target.searchParams.get('assistant_commerce_document'),document);
 assert.equal(target.searchParams.get('assistant_commerce_order_offset'),'20');
 assert.equal(commerceGeneratedPulseHref(org,document,'\n',quote,costing),null);
});

test('Pulse opens the exact GED record with both its Pulse return and freshly verified Commerce return',()=>{
 const pulse=new URL(commerceGeneratedPulseHref(org,document,'QU-135',quote,costing)??'', 'https://example.test');
 const ged=commerceGeneratedPulseCatalogueHref(org,pulse.searchParams,document,'QU-135',3);
 assert.ok(ged);
 const target=new URL(ged,'https://example.test');
 assert.equal(target.searchParams.get('ged_origin'),'pulse-search');
 assert.equal(target.searchParams.get('ged_pulse_search_document'),document);
 assert.equal(target.searchParams.get('ged_pulse_page'),'3');
 assert.equal(readDocumentPulseReturn(org,target.searchParams,false),pulse.pathname+'?'+new URLSearchParams({
  assistant_domain:'ged',assistant_intent:'ged-find',assistant_document:'QU-135',assistant_document_search:'open',assistant_document_page:'3',assistant_search_document:document,
 }).toString());
 const commerce=commerceGeneratedCatalogueReturnHref(org,record,target.searchParams);
 assert.equal(commerce,`/${org}/commerce/workflow?section=documents&type=quote&costingQuoteId=${quote}&costingVersionId=${costing}&costingDocumentId=${document}`);
});

test('the continuity fails closed on a different, duplicate or malformed source',()=>{
 const pulse=new URL(commerceGeneratedPulseHref(org,document,'QU-135',quote,costing)??'','https://example.test');
 assert.equal(commerceGeneratedPulseCatalogueHref(org,pulse.searchParams,id(9),'QU-135'),null);
 pulse.searchParams.append('assistant_commerce_quote',id(9));
 assert.equal(commerceGeneratedPulseCatalogueHref(org,pulse.searchParams,document,'QU-135'),null);
 const duplicatedOrderOrigin=new URLSearchParams({quoteOrigin:'order',sourceOrderId:order,sourceOrderVersion:orderVersion});
 duplicatedOrderOrigin.append('quoteOrigin','order');
 assert.equal(commerceGeneratedPulseHref(org,document,'QU-135',quote,costing,duplicatedOrderOrigin),null);
 const duplicatedOrder=new URL(commerceGeneratedPulseHref(org,document,'QU-135',quote,costing,
  new URLSearchParams({quoteOrigin:'order',sourceOrderId:order,sourceOrderVersion:orderVersion}))??'','https://example.test');
 duplicatedOrder.searchParams.append('assistant_commerce_order',order);
 duplicatedOrder.searchParams.append('assistant_commerce_order_version',orderVersion);
 assert.equal(commerceGeneratedPulseCatalogueHref(org,duplicatedOrder.searchParams,document,'QU-135'),null);
 const forged=new URLSearchParams({ged_origin:'pulse-search',ged_document:document,ged_pulse_search_document:document,
  ged_commerce_pulse:'1',ged_commerce_document:document,ged_commerce_quote:quote,ged_commerce_costing:costing});
 forged.append('ged_commerce_pulse','1');
 assert.equal(commerceGeneratedCatalogueReturnHref(org,record,forged),null);
});

test('the mounted Commerce and Pulse views expose the bilingual governed workflow without reading file contents',()=>{
 const generated=readFileSync('src/components/p6/P6GeneratedDocumentButton.tsx','utf8');
 const costingSource=readFileSync('src/components/p6/P6CostingSheet.tsx','utf8');
 const pulseSource=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 const contract=readFileSync('src/lib/business/commerceGeneratedDocuments.ts','utf8');
 assert.match(generated,/documentId&&pulseHref\?<Link[^>]+href=\{pulseHref\}>\{copy\.pulse\}<\/Link>:null/);
 assert.match(costingSource,/pulseHref=\{commerceGeneratedPulseHref\(orgId,doc\.id,searchQuery,quoteId,costingId/);
 assert.match(pulseSource,/commerceGeneratedPulseCatalogueHref\(\s*orgId,searchParams,documentId,requestedDocumentQuery\?\?'',documentPage\+1\)/);
 assert.match(contract,/Consulter cette fiche dans P6ONE Pulse/);
 assert.match(contract,/Review this record in P6ONE Pulse/);
 const pulseContract=contract.slice(contract.indexOf('export function commerceGeneratedPulseHref'),contract.indexOf('export function commerceGeneratedCatalogueReturnHref'));
 assert.doesNotMatch(pulseContract,/download_url|source_reference|fetch\(|method:\s*['"]POST/);
});
