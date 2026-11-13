import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialPdfConfig,type CommercialPdfData} from '../../src/lib/business/commercialPdf.ts';
test('PTF client PDF uses approved chapters and exact dates, no internal costing or unclassified fields',()=>{
 const data:CommercialPdfData={kind:'PTF_CLIENT_PROPOSAL',reference:'QUOTE-QA',version:2,generatedAt:'2026-10-13T06:00:00Z',client:'QA NOVA',opportunity:'OPP-QA',author:'Acteur QA',currency:'EUR',scope:'QA scope',planning:'Historique global19/03/2027',terms:{},validUntil:'2026-12-31',lines:[{lot:'L2',designation:'Automatismes',quantity:'50',unit:'j',unitSalePrice:'1200',unitCost:'850'}],saleMinor:12000000,costMinor:8400000,marginMinor:3600000,risks:['SECRET_RISK'],ptf:{id:'version2',content:{object:'Simulation QA',deliveries:'D2=26/02/2027',management_risks:'Risque client explicitement partagé',internal_cost:'SECRET_COST'},createdAt:'2026-10-12T12:00:00Z',approvedAt:'2026-10-12T14:00:00Z',status:'APPROVED',isFixture:true,clientEventType:'ACCEPTED',clientEventId:'qa-event'}};
 const pdf=commercialPdfConfig(data),text=JSON.stringify(pdf);
 assert.equal(pdf.chapters?.length,11);assert.match(text,/26\/02\/2027/);assert.match(text,/31\/12\/2026/);assert.match(text,/Simulation QA explicite/);
 assert.match(text,/approuvée en interne/);assert.match(text,/Risque client explicitement partagé/);assert.doesNotMatch(text,/SECRET|Coût interne|Marge interne|unitCost|84.000/);
 assert.throws(()=>commercialPdfConfig({...data,ptf:{...data.ptf!,status:'DRAFT'}}),/PTF_DOCUMENT_APPROVED_CURRENT_REQUIRED/);
});
