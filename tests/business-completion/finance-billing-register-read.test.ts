import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as billing from '../../src/lib/finance/billingDocumentRegister.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {billingRegisterError,billingRegisterProjectIds,matchesBillingRegisterScope,readBillingRegisterPage}
 from '../../src/lib/finance/billingDocumentRegister.ts';

const id='10000000-0000-0000-0000-000000000091';
const clientId='10000000-0000-0000-0000-000000000021';
const projectId='10000000-0000-0000-0000-000000000071';
const otherProjectId='10000000-0000-0000-0000-000000000072';
const issuedSummary={id,clientId,kind:'bl',version:1,currency:'EUR',status:'issued',reference:'BL-2026-001',
 issuedAt:'2026-12-01T10:00:00+00:00',periodStart:'2026-11-29',periodEnd:'2026-12-03',projectId,totalCents:'9007199254740994'};
const source={...issuedSummary,createdAt:'2026-11-28 09:00:00+00',
 lines:[{lineNumber:1,projectId,totalCents:'9007199254740993'},{lineNumber:2,projectId:otherProjectId,totalCents:'1'}]};

test('reads BL totals as exact cents and preserves one document covering two projects',()=>{
 const {rows,nextCursor}=readBillingRegisterPage({rows:[source],nextCursor:id},'bl',1,null);
 const [document]=rows;
 assert.equal(document.totalCents,'9007199254740994');
 assert.equal(document.reference,'BL-2026-001');
 assert.deepEqual(billingRegisterProjectIds(document),[projectId,otherProjectId]);
 assert.equal(nextCursor,id);
 assert.equal(matchesBillingRegisterScope(document,{projectId:otherProjectId,month:'2026-12'}),true);
 assert.equal(matchesBillingRegisterScope(document,{projectId:otherProjectId,month:'2026-11'}),true);
 assert.equal(matchesBillingRegisterScope(document,{month:'2026-10'}),false);
 assert.equal(matchesBillingRegisterScope(document,{year:'2027'}),false);
});

test('rejects invalid pagination, mixed kinds, mismatched totals, or unconfirmed issued values',()=>{
 const parse=(rows:unknown[],nextCursor:string|null=null,after:string|null=null)=>readBillingRegisterPage({rows,nextCursor},'bl',2,after);
 assert.throws(()=>parse([source],id),/RESPONSE_INVALID/);
 assert.throws(()=>parse([source],null,id),/RESPONSE_INVALID/);
 assert.throws(()=>parse([source,source]),/RESPONSE_INVALID/);
 assert.throws(()=>parse([{...source,kind:'bdf'}]),/RESPONSE_INVALID/);
 assert.throws(()=>parse([{...source,totalCents:'9007199254740993'}]),/RESPONSE_INVALID/);
 assert.throws(()=>parse([{...source,periodStart:'2026-11-33'}]),/RESPONSE_INVALID/);
 assert.throws(()=>parse([{...source,status:'draft'}]),/RESPONSE_INVALID/);
});

test('keeps unavailable issuance and zero distinct, and classifies legacy or restricted RPCs',()=>{
 const row={...source,kind:'bdf',status:'unavailable',reference:undefined,issuedAt:undefined,
  periodStart:undefined,periodEnd:undefined,totalCents:'0',lines:[{lineNumber:1,totalCents:'0'}]};
 const [document]=readBillingRegisterPage({rows:[row],nextCursor:null},'bdf',25,null).rows;
 assert.equal(document.totalCents,'0');
 assert.equal(document.status,'unavailable');
 assert.equal(matchesBillingRegisterScope(document,{month:'2026-12'}),false);
 assert.equal(billingRegisterError('PGRST202'),'unavailable');
 assert.equal(billingRegisterError('42883'),'unavailable');
 assert.equal(billingRegisterError('42501'),'restricted');
 assert.equal(billingRegisterError('54000'),'bounded');
 assert.equal(billingRegisterError('22023'),'cursor');
});

const issuedBdf={...source,kind:'bdf',reference:'BFA-2026-001',
 lines:[{...source.lines[0],orderId:projectId},source.lines[1]],
 relatedDeliveryReferences:['BL-2026-001','BL-2026-1000'],relatedOrderReferences:['ORDER-2026-009']};

test('related BL references are optional, exact and confined to the issued author BdF',()=>{
 const parse=(row:unknown,kind:'bl'|'bdf'='bdf')=>readBillingRegisterPage({rows:[row],nextCursor:null},kind,1,null).rows[0];
 assert.deepEqual(parse(issuedBdf).relatedDeliveryReferences,issuedBdf.relatedDeliveryReferences);
 assert.equal(parse({...issuedBdf,relatedDeliveryReferences:undefined}).relatedDeliveryReferences,undefined);
 for(const row of [{...issuedBdf,relatedDeliveryReferences:['INV-2026-001']},
   {...issuedBdf,relatedDeliveryReferences:['BL-2026-001','BL-2026-001']},
   {...issuedBdf,status:'draft',reference:undefined,issuedAt:undefined}]) {
   assert.throws(()=>parse(row),/RESPONSE_INVALID/);
 }
 assert.throws(()=>parse({...source,relatedDeliveryReferences:['BL-2026-001']},'bl'),/RESPONSE_INVALID/);
 assert.throws(()=>billing.readBillingSupervisionPage({rows:[{...issuedSummary,kind:'bdf',reference:'BFA-2026-001',
   relatedDeliveryReferences:['BL-2026-001']}],nextCursor:null},'bdf',1,null),/RESPONSE_INVALID/);
});

test('projects only bounded distinct order references for author lines, never in COPIL',()=>{
 const row={...issuedBdf,lines:[{...issuedBdf.lines[0],orderId:projectId},issuedBdf.lines[1]],
  relatedOrderReferences:['ORDER-2026-009']};
 const read=(candidate:unknown)=>readBillingRegisterPage({rows:[candidate],nextCursor:null},'bdf',1,null).rows[0];
 assert.deepEqual(read(row).relatedOrderReferences,['ORDER-2026-009']);
 assert.equal(read({...row,relatedOrderReferences:undefined}).relatedOrderReferences,undefined);
 assert.throws(()=>read({...row,lines:source.lines}),/RESPONSE_INVALID/);
 assert.throws(()=>read({...row,relatedOrderReferences:['ORDER-2026-009','ORDER-2026-009']}),/RESPONSE_INVALID/);
 assert.throws(()=>billing.readBillingSupervisionPage({rows:[{...issuedSummary,
  relatedOrderReferences:row.relatedOrderReferences}],nextCursor:null},'bl',1,null),/RESPONSE_INVALID/);
});
const supervisionPage=billing.readBillingSupervisionPage({rows:[issuedSummary],nextCursor:id},'bl',1,null);
test('COPIL reads issued summaries with exact cents and rejects author-level detail or bad cursor',()=>{
 const [document]=supervisionPage.rows;
 assert.equal(document.totalCents,'9007199254740994');
 assert.equal(document.createdAt,undefined);
 assert.deepEqual(document.lines,[]);
 assert.equal(matchesBillingRegisterScope(document,{projectId,month:'2026-11'}),true);
 assert.equal(matchesBillingRegisterScope(document,{projectId:otherProjectId}),false);
 for(const invalid of [{...issuedSummary,status:'draft'},source,{...issuedSummary,reference:'BL-2026-0999'},
  {...issuedSummary,periodEnd:'2026-11-18'},{...issuedSummary,clientId:null}]) {
   assert.throws(()=>billing.readBillingSupervisionPage({rows:[invalid],nextCursor:null},'bl',25,null),/RESPONSE_INVALID/);
 }
 assert.throws(()=>billing.readBillingSupervisionPage({rows:[issuedSummary],nextCursor:id},'bl',25,null),/RESPONSE_INVALID/);
});

const componentPath='src/components/finance/FinanceBillingDocumentRegister.tsx';
const compiled=ts.transpileModule(readFileSync(componentPath,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;
const tenantId='10000000-0000-0000-0000-000000000001';
const actorId='10000000-0000-0000-0000-000000000011';
function renderRegister(language:'FR'|'EN',queryError?:string,activeTenant=tenantId,ordinary='legacy',
  options:{supervision?:boolean;fetching?:boolean;supervisionAvailable?:boolean;openDrawer?:boolean;kind?:'bl'|'bdf'}={}) {
 const kind=options.kind??'bl';
 let queryCount=0;
 const dependencies:Record<string,unknown>={
   react:{...React,useState:(initial:unknown)=>React.useState(
     options.supervision&&initial==='authored'?'supervision':options.openDrawer&&initial===null?id:initial)},
   '@tanstack/react-query':{useQuery:({queryKey,enabled}:{queryKey:string[];enabled?:boolean})=>{
     if(queryKey[0]==='finance-billing-supervision-availability') {
       assert.deepEqual(queryKey.slice(1),[actorId,tenantId,kind]);
       return {isSuccess:options.supervisionAvailable===true};
     }
     if(queryKey[0]==='finance-billing-ordinary-restitution') {
       assert.equal(queryKey[4],options.supervision?'supervision':'authored');
       return enabled?{data:ordinary,isFetching:options.fetching}:{};
     }
     queryCount++;
     assert.equal(queryKey[4],options.supervision?'supervision':'authored');
     return queryError?{error:new Error(queryError)}:{data:options.supervision?supervisionPage:
       readBillingRegisterPage({rows:[kind==='bdf'?issuedBdf:source],nextCursor:id},kind,1,null)};
   }},
   '@/components/p6/P6DataTable':{P6DataTable:(props:{
     rows:billing.BillingRegisterDocument[];columns:{label:string;value:(row:billing.BillingRegisterDocument)=>React.ReactNode}[];
     canCopy:boolean;canExport:boolean;exportConfig?:{columns?:unknown[]};
   })=>React.createElement('section',{'data-copy':props.canCopy,'data-export':props.canExport,'data-export-cols':props.exportConfig?.columns?.length},props.columns.map(column=>
     React.createElement('p',{key:column.label},column.label,' ',column.value(props.rows[0]))))},
   '@/components/p6/P6ExportPolicy':{P6ExportPolicyProvider:({children}:{children:React.ReactNode})=>children,useP6ExportPolicy:()=>({copy:{allowed:true},allowed:false})},
   '@/components/p6/P6BusinessBadge':{P6SemanticBadge:()=>null},
   '@/components/p6/P6Primitives':{
     P6Button:'button', P6Drawer:({children}:{children:React.ReactNode})=>children, P6PropertyGrid:({items}:{items:{label:string;value:React.ReactNode}[]})=>
       React.createElement('div',{'data-drawer-properties':true},items.map(item=>
         React.createElement('p',{key:item.label},item.label,' ',item.value))),
     P6EmptyState:({description}:{description:string})=>React.createElement('p',null,description),
   },
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:activeTenant},allowedModules:['finance']})},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   '@/lib/AuthContext':{useAuth:()=>({rawUser:{id:actorId}})},
   '@/lib/p6-ui/formatters':formatters,
   '@/lib/supabase/client':{createClient:()=>assert.fail('SSR should never send a live request')},
   '@/lib/finance/billingDocumentRegister':billing,
   './FinanceBillingIssueAction':{FinanceIssuedBillingPdf:(props:{organizationId:string;receipt:{id:string;version:number};reference:string})=>
     React.createElement('span',{'data-pdf-tenant':props.organizationId,'data-pdf-id':props.receipt.id,'data-pdf-reference':props.reference})},
   './FinanceBillingLifecyclePanel':{FinanceBillingLifecyclePanel:(props:{reference:string;version:number})=>
     React.createElement('span',{'data-lifecycle-reference':props.reference,'data-lifecycle-version':props.version}),
     FinanceBillingVisaQueue:(props:{organizationId:string;actorId:string;kind:string;language:string})=>{
       assert.deepEqual(props,{organizationId:tenantId,actorId,kind,language});
       return null;
     }},
   './FinanceBillingInvoicePanel':{FinanceBillingInvoicePanel:(props:{organizationId:string;reference:string;actorId:string})=>
     React.createElement('span',{'data-invoice-tenant':props.organizationId,'data-invoice-reference':props.reference,'data-invoice-actor':props.actorId})},
   './FinanceBillingBlReceipt':{FinanceBillingBlAvailabilityLookup:(props:{organizationId:string;canRecord:boolean})=>
     React.createElement('span',{'data-evidence-tenant':props.organizationId,'data-evidence-review':props.canRecord})},
 };
 const fallback=createRequire(import.meta.url);
 const exported:{FinanceBillingDocumentRegister?:React.ComponentType<{organizationId:string;kind:'bl'|'bdf';projects:never[]}>}={};
 new Function('require','exports',compiled)((name:string)=>dependencies[name]??fallback(name),exported);
 assert.ok(exported.FinanceBillingDocumentRegister);
 const html=renderToStaticMarkup(React.createElement(exported.FinanceBillingDocumentRegister,{organizationId:tenantId,kind,projects:[]}));
 return {html,queryCount};
}

test('mounts the read-only register with guarded copy and pagination and separates absent RPC from denial in FR and EN',()=>{
 const {html,queryCount}=renderRegister('FR');
 assert.equal(queryCount,1);
 assert.match(html,/data-copy="true" data-export="false"/);
 assert.match(html,/N° BL BL-2026-001/);
 assert.match(html,/data-evidence-tenant="10000000-0000-0000-0000-000000000001" data-evidence-review="true"/);
 assert.match(html,/Page<!-- --> 1|Page 1|Page <!-- -->1/);
 assert.match(html,/Suivante/);
 assert.match(renderRegister('FR','PGRST202').html,/indisponible sur ce serveur/);
 assert.match(renderRegister('EN','42501').html,/requires authorised Finance access and an AAL2 session/);
 assert.deepEqual(renderRegister('EN',undefined,clientId),{html:'',queryCount:0});
});

test('opens the read-only PDF of the exact issued document, outside the steering register',()=>{
 const result=renderRegister('FR',undefined,tenantId,'allowed',{openDrawer:true});
 assert.ok(result.html.includes(`data-pdf-tenant="${tenantId}" data-pdf-id="${id}" data-pdf-reference="BL-2026-001"`));
 assert.match(result.html,/data-lifecycle-reference="BL-2026-001" data-lifecycle-version="1"/);
 assert.doesNotMatch(renderRegister('FR',undefined,tenantId,'allowed',{supervision:true,openDrawer:true}).html,/data-pdf-reference/);
});

test('the author register and drawer show associated order and delivery references in both languages',()=>{
 const opts={kind:'bdf' as const};
 assert.match(renderRegister('FR',undefined,tenantId,'allowed',opts).html,/N° BL associé BL-2026-001 · BL-2026-1000/);
 assert.match(renderRegister('EN',undefined,tenantId,'allowed',opts).html,/Related delivery note BL-2026-001 · BL-2026-1000/);
 assert.match(renderRegister('FR',undefined,tenantId,'allowed',opts).html,/data-export-cols="5"/);
 for(const [language,label] of [['FR','N° commande'],['EN','Order number']] as const){
   const {html}=renderRegister(language,undefined,tenantId,'allowed',{...opts,openDrawer:true});
   assert.equal([...html.matchAll(new RegExp(label+' ORDER-2026-009','g'))].length,2);
 }
 assert.doesNotMatch(renderRegister('FR',undefined,tenantId,'allowed',{...opts,supervision:true}).html,/N° BL associé/);
});

test('opens the invoice panel only from the author’s issued billing request',()=>{
 const opts={kind:'bdf' as const,openDrawer:true};
 const visible=renderRegister('FR',undefined,tenantId,'allowed',opts).html;
 assert.match(visible,/data-invoice-tenant="[^"]+" data-invoice-reference="BFA-2026-001" data-invoice-actor="[^"]+"/);
 assert.doesNotMatch(renderRegister('FR',undefined,tenantId,'allowed',{...opts,supervision:true}).html,/data-invoice-reference/);
 assert.doesNotMatch(renderRegister('FR',undefined,tenantId,'allowed',{...opts,kind:'bl'}).html,/data-invoice-reference/);
});

test('ordinary restitution is opt-in and an explicit denial cannot fall back to legacy copy',()=>{
 assert.match(renderRegister('FR',undefined,tenantId,'allowed').html,/data-copy="true" data-export="true"/);
 assert.match(renderRegister('EN',undefined,tenantId,'denied').html,/data-copy="false" data-export="false"/);
});

test('COPIL uses its own guarded restitution and excludes unprojected columns',()=>{
 const opts={supervision:true};
 const {html,queryCount}=renderRegister('FR',undefined,tenantId,'allowed',opts);
 assert.equal(queryCount,1);
 assert.match(html,/Documents émis · COPIL/);
 assert.match(html,/N° BL BL-2026-001/);
 assert.match(html,/data-copy="true" data-export="true"/);
 assert.doesNotMatch(html,/Commentaire|N° commande|Prochaine action/);
 assert.match(renderRegister('FR',undefined,tenantId,'denied',opts).html,/data-copy="false" data-export="false"/);
 assert.match(renderRegister('FR',undefined,tenantId,'legacy',opts).html,/data-copy="false" data-export="false"/);
 assert.match(renderRegister('FR','PGRST202',tenantId,'allowed',opts).html,/Le registre COPIL est indisponible/);
 assert.match(renderRegister('EN','42501',tenantId,'allowed',opts).html,/Finance access to the issued documents/);
});

test('COPIL selector is visible only after a successful scoped capability check',()=>{
 assert.doesNotMatch(renderRegister('FR').html,/Documents émis · COPIL/);
 assert.match(renderRegister('FR',undefined,tenantId,'legacy',{supervisionAvailable:true}).html,/Documents émis · COPIL/);
});
test('ordinary restitution is disabled while permissions are refreshed',()=>{
 assert.match(renderRegister('FR',undefined,tenantId,'allowed',{fetching:true}).html,/data-copy="false" data-export="false"/);
 assert.match(renderRegister('FR',undefined,tenantId,'legacy',{fetching:true}).html,/data-copy="false" data-export="false"/);
});

test('canonical Finance mounts the register for BL and BdF under the same tenant and artifact policy',()=>{
 const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
 const provider=page.indexOf('<P6ExportPolicyProvider value=');
 const register=page.indexOf('<FinanceBillingDocumentRegister');
 const providerEnd=page.indexOf('</P6ExportPolicyProvider>',register);
 assert.ok(provider>=0&&register>provider&&providerEnd>register);
 assert.match(page,/inDelivery && activeFinanceScope && organizationId && <FinanceBillingDocumentRegister\s+organizationId=\{organizationId\} kind=\{section==="billing-requests"\?"bdf":"bl"\} projects=\{projects\}\s+projectId=\{projectFilter\|\|undefined\} month=\{monthFilter\|\|undefined\} year=\{yearFilter\|\|undefined\}/);
 assert.match(page,/inDelivery && canWrite && activeFinanceScope && organizationId && <FinanceBillingDraftForm/);
 assert.match(page,/inDelivery && <FinanceBillingDeliveryReview/);
});

test('le registre lit le même numéro officiel BL/BFA au-delà de 999 sans alias',()=>{
 assert.equal(readBillingRegisterPage({rows:[{...source,reference:'BL-2026-1000'}],nextCursor:null},'bl',25,null).rows[0].reference,'BL-2026-1000');
 const request={...source,kind:'bdf',reference:'BFA-2026-1000'};
 assert.equal(readBillingRegisterPage({rows:[request],nextCursor:null},'bdf',25,null).rows[0].reference,'BFA-2026-1000');
 assert.throws(()=>readBillingRegisterPage({rows:[{...request,reference:'BFA-2026-0999'}],nextCursor:null},'bdf',25,null),/RESPONSE_INVALID/);
});

test('both issued register contracts preserve a canonical cancelled or archived state',()=>{
 const cancelled=readBillingRegisterPage({rows:[{...source,lifecycleStatus:'cancelled'}],nextCursor:null},'bl',25,null);
 assert.equal(cancelled.rows[0].lifecycleStatus,'cancelled');
 const archived=billing.readBillingSupervisionPage({rows:[{...issuedSummary,lifecycleStatus:'archived'}],nextCursor:null},'bl',25,null);
 assert.equal(archived.rows[0].lifecycleStatus,'archived');
});
