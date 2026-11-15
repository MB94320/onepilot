import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {orderLineTotal,orderTotal,orderAmountReconciliation,orderLinesFromCosting,type OrderLine} from '../../src/lib/business/orders.ts';
import {businessCommandModules,validateBusinessCommand} from '../../src/lib/business/command.ts';
const line:OrderLine={id:'ordered',quoteLineId:'quoted',lot:'Étude',designation:'Étude',quantity:'2.5',unitPrice:'200.20',dueDate:'2026-11-01',deliverable:'Étude',status:'PENDING'};
test('order publication remains visible after quote acceptance without weakening scoped version guards',()=>{const sql=readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql','utf8');const read=sql.slice(sql.indexOf('CREATE FUNCTION p6one_delivery.order_detail('),sql.indexOf('CREATE FUNCTION public.p6_import_validate('));assert.doesNotMatch(read,/q\.client_accepted_at IS NULL/);for(const check of ["public.p6one_authorize(p_tenant,'commerce','APPROVE')","ov.status='DRAFT'","ov.version=(SELECT max(version)","cv.status='PUBLISHED'","cv.quote_version_id=","d.amount*100=","q.organization_id=p_tenant","gate_approved"])assert.ok(read.includes(check),check);});
test('order amounts preserve cents and six-decimal quantities; duplicate and malformed lines fail',()=>{assert.equal(orderLineTotal(line),50050);assert.equal(orderTotal([line]),50050);assert.throws(()=>orderTotal([line,line]),/INVALID_ORDER_VERSION/);assert.throws(()=>orderLineTotal({...line,unitPrice:'1.001'}),/INVALID_COSTING_NUMBER/);assert.throws(()=>orderLineTotal({...line,quantity:'0'}),/INVALID_COSTING_QUANTITY/);});
test('registered amounts reconcile in exact cents without inferring currency or rounding an invalid source',()=>{
 assert.deepEqual(orderAmountReconciliation(0,'0.00','EUR',undefined),{
  minor:0,lineCurrency:'EUR',recordedCurrency:null,currencyDeclared:false,state:'matched',delta:0,
 });
 assert.equal(orderAmountReconciliation(30,'0.3000','EUR','EUR').state,'matched');
 assert.equal(orderAmountReconciliation(30,0.31,'EUR','EUR').delta,-1);
 assert.equal(orderAmountReconciliation(30,0.29,'EUR','EUR').delta,1);
 for(const unverified of [null,'   ','1.001',Number.POSITIVE_INFINITY,'999999999999999999.99']){
  assert.equal(orderAmountReconciliation(0,unverified,'EUR','EUR').state,'amount-unavailable');
 }
 assert.equal(orderAmountReconciliation(100,1,'EUR','USD').state,'currency-mismatch');
 assert.equal(orderAmountReconciliation(100,1,'EUR','USD').delta,null);
 assert.equal(orderAmountReconciliation(100,1,'EUR','XYZ').state,'currency-unavailable');
});
test('copying quote lines keeps explicit canonical linkage, terms and fresh order row IDs',()=>{const rows=orderLinesFromCosting([{id:'quoted',lot:'Étude',designation:'Étude',description:'',unit:'jour',quantity:'2.5',unitCost:'100.10',unitSalePrice:'200.20',costType:'PRESTATION'}],{deliveryDate:'2026-11-01',deliverables:'Étude'});assert.equal(rows[0].quoteLineId,'quoted');assert.notEqual(rows[0].id,'quoted');assert.equal(rows[0].dueDate,'2026-11-01');assert.equal(rows[0].deliverable,'Étude');assert.equal(orderTotal(rows),50050);});
test('order commands stay Commerce scoped and reject client tenant substitution',()=>{for(const operation of ['CREATE_ORDER_VERSION','PUBLISH_ORDER_VERSION'] as const){assert.deepEqual(businessCommandModules(operation,{}),['commerce']);const body={operation,requestId:'f5700000-0000-4000-8000-000000000001',targetId:'f5700000-0000-4000-8000-000000000002',reason:'Rapprochement',payload:{}};assert.equal(validateBusinessCommand(body).operation,operation);assert.throws(()=>validateBusinessCommand({...body,tenantId:'foreign'}));}});
test('order UI uses server persistence, version publication, refetch and shared Golden surfaces',()=>{const ui=readFileSync('src/components/p6/P6OrderSheet.tsx','utf8'),api=readFileSync('src/app/api/organizations/[orgId]/business/route.ts','utf8'),sql=readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql','utf8');for(const contract of ['P6DataTable','P6ActionMenu','P6BusinessForm','CREATE_ORDER_VERSION','PUBLISH_ORDER_VERSION','await query.refetch()','commercialTerms:terms'])assert.ok(ui.includes(contract));assert.match(api,/p6_order_detail/);assert.match(sql,/ov.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED'/);assert.match(sql,/CRITICAL_ORDER_VARIANCE/);assert.match(sql,/t.allow_waiver AND coalesce/);assert.match(sql,/CREATE TRIGGER lot6b_order_immutable/);assert.match(sql,/order_version_id/);});
test('saving from an older order page reloads recent versions and keeps the returned id',()=>{
 const ui=readFileSync('src/components/p6/P6OrderSheet.tsx','utf8');
 assert.match(ui,/queryKey:\[\.\.\.orderQueryKey,preferredOffset,orderVersionId\]/);
 assert.match(ui,/async function saveVersion\(\)\{[\s\S]*?await command\('CREATE_ORDER_VERSION'[\s\S]*?invalidateQueries\(\{queryKey:orderQueryKey,refetchType:'none'\}\);\s*onOrderVersionChange\(saved\.id,0\);\s*setEditing\(false\);\s*if\(offset===0\)await query\.refetch\(\);/);
 assert.match(ui,/selected=orderVersionId\?data\?\.versions\.find\(v=>v\.id===versionId\):data\?\.versions\[0\]/);
 assert.match(ui,/onSave=\{saveVersion\}/);
});

test('order reconciliation reads the selected authorized costing version and reports missing inputs',()=>{
 const ui=readFileSync('src/components/p6/P6OrderSheet.tsx','utf8');
 assert.match(ui,/readCommerceCostingReference\(quoteId,costingId,/);
 assert.match(ui,/AbortSignal\.timeout\(12_000\)/);
 assert.match(ui,/quoteQuery\.data\.versions\.filter\(v=>v\.id===choice\.id&&v\.quote_id===choice\.quote_id\)/);
 assert.match(ui,/referenceCosting=matchingCostings\?\.length===1\?matchingCostings\[0\]:null/);
 assert.match(ui,/disabled=\{!data\.quoteOptions\.length\} disabledReason=\{copy\.noEligible\}/);
 assert.match(ui,/orderAmountMinor===null\?copy\.notAvailable/);
 assert.match(ui,/versionValid=Boolean\(data\?\.canCreate&&referenceCosting&&amount\.state==='matched'/);
 assert.match(ui,/orderDraftHasReferenceData\(lines,scope,terms,/);
 assert.match(ui,/confirmOrderDraftReplacement\(referenceReplacementPending,referenceDataEntered\(\),confirmChange,/);
});

test('the active order drawer, line actions and shared commercial terms use a bilingual contract',()=>{
 const ui=readFileSync('src/components/p6/P6OrderSheet.tsx','utf8');
 const terms=readFileSync('src/components/p6/P6CommercialTerms.tsx','utf8');
 const copy=readFileSync('src/components/p6/p6OrderSheetCopy.ts','utf8');
 for(const member of ['drawer','noEligible','openAvv','copyLines','reconcile','saveHelp']) assert.ok(ui.includes('copy.'+member));
 assert.match(copy,/Order · Lines and reconciliation/);
 assert.match(copy,/Commercial and delivery terms/);
 assert.match(terms,/formatP6Date\(value\.deliveryDate,\{locale:english\?'en':'fr'/);
 assert.match(ui,/formatP6Currency\(minor\/100,\{locale,currency/);
});
