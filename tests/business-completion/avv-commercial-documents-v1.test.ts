import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as continuity from '../../src/lib/business/commerceContinuity.ts';
import * as sources from '../../src/lib/business/avvCommercialDocuments.ts';
import * as labels from '../../src/lib/business/avvDossierCopy.ts';
import * as documentCopy from '../../src/components/p6/p6CommercialDocumentsCopy.ts';
import {resourcePagedCollection} from '../../src/lib/hr/resourcePagedCollection.ts';

const id=(suffix:number)=>`20542402-17a3-43a8-920f-72489ef0e${String(suffix).padStart(3,'0')}`;
const tenant=id(1),opportunity=id(2),party=id(3),quote=id(4),order=id(5),other=id(6),slug='demo-commerce';
const doc=(documentId:string,type:string,reference:string)=>({id:documentId,organization_id:tenant,opportunity_id:opportunity,third_party_id:party,
 document_type:type,reference,title:`Business document ${reference}`,status:'ACTIVE',content:'Not part of the list'});
const rows=[doc(quote,'quote','QUOTE-01'),doc(order,'order','ORDER-01')];
const dossier={opportunity:{id:opportunity,reference:'OPP-01',title:'Presales'},canWrite:false,requirements:[],risks:[],needs:[],skills:[]};
const read=(path:string)=>readFileSync(path,'utf8');
const compile=(path:string)=>ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const routeCode=compile('src/app/api/organizations/[orgId]/business/route.ts');
const uiCode=compile('src/components/p6/P6AvvDossier.tsx');
const fallback=createRequire(import.meta.url);

type Options={denied?:boolean;badDossier?:boolean;docs?:typeof rows;unavailable?:boolean;wrongCount?:boolean;query?:string};
async function route(options:Options={}){
 const calls:string[][]=[];
 const result=options.docs??rows;
 const bindings:Record<string,unknown>={
  'next/server':{NextResponse:Response},'@/lib/business/commerceContinuity':continuity,'@/lib/business/avvCommercialDocuments':sources,
  '@/lib/hr/resourcePagedCollection':{resourcePagedCollection},'@/lib/business/command':{businessErrors:{GRANT_DENIED:'Denied',VALIDATION_ERROR:'Invalid'}},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenant,slug}],allowedModules:['commerce']})},
  '@/lib/supabase/server':{createClient:async()=>({
   rpc(name:string,payload:Record<string,unknown>){
    assert.equal(name,'p6_avv_detail');
    assert.deepEqual(payload,{p_tenant:tenant,p_opportunity:opportunity});
    calls.push(['rpc',name]);
    return options.denied?{data:null,error:{message:'GRANT_DENIED'}}:
     {data:options.badDossier?{...dossier,opportunity:{...dossier.opportunity,id:other}}:dossier,error:null};
   },
   from(table:string){
    calls.push(['from',table]);
    const query={
     select(fields:string){calls.push(['select',fields]);return query;},
     eq(key:string,value:string){calls.push(['eq',key,value]);return query;},
     in(key:string,values:string[]){calls.push(['in',key,...values]);return query;},
     neq(key:string,value:string){calls.push(['neq',key,value]);return query;},
     order(key:string){calls.push(['order',key]);return query;},
     range(from:number,to:number){assert.deepEqual([from,to],[0,99]);return query;},
     abortSignal(signal:AbortSignal){
      assert.ok(signal instanceof AbortSignal);
      return table==='commercial_documents'?Promise.resolve({data:result,count:result.length+(options.wrongCount?1:0),error:options.unavailable?Error('Unavailable'):null}):query;
     },
     maybeSingle:async()=>({data:table==='commercial_opportunities'?{third_party_id:party}:{id:party},error:null}),
    };
    return query;
   },
  })},
 };
 const exported={} as {GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>};
 new Function('require','exports',routeCode)((name:string)=>bindings[name]??{},exported);
 const response=await exported.GET(new Request(`https://example.invalid/api?module=commerce&avvOpportunity=${opportunity}${options.query??'&avvDocuments=1'}`),{params:Promise.resolve({orgId:slug})});
 return {status:response.status,body:await response.json(),headers:response.headers,calls};
}

test('the AVV handler reads the exact tenant, opportunity and customer only after the guarded dossier read',async()=>{
 const allowed=await route();
 assert.equal(allowed.status,200);
 assert.equal(allowed.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(allowed.body.commercialSource,{tenant,opportunity,documents:[
  {id:quote,type:'quote',reference:'QUOTE-01',title:'Business document QUOTE-01',status:'ACTIVE'},
  {id:order,type:'order',reference:'ORDER-01',title:'Business document ORDER-01',status:'ACTIVE'},
 ]});
 assert.doesNotMatch(JSON.stringify(allowed.body),/Not part of the list/);
 assert.deepEqual(allowed.calls[0],['rpc','p6_avv_detail']);
 assert.deepEqual(allowed.calls.slice(allowed.calls.findIndex(row=>row[1]==='commercial_documents')),[
  ['from','commercial_documents'],['select','id,organization_id,opportunity_id,third_party_id,document_type,reference,title,status'],
  ['eq','organization_id',tenant],['eq','opportunity_id',opportunity],['eq','third_party_id',party],['in','document_type','quote','order'],['neq','status','ARCHIVED'],['order','id'],
 ]);
 for(const input of [{denied:true},{badDossier:true},{query:'&avvDocuments=1&avvDocuments=1'}]){
  const blocked=await route(input);
  assert.ok(blocked.status>=400);
  assert.ok(!blocked.calls.some(row=>row[1]==='commercial_documents'));
 }
 const historic=await route({query:''});
 assert.equal(historic.status,200);
 assert.ok(!Object.hasOwn(historic.body,'commercialSource'));
 assert.ok(!historic.calls.some(row=>row[1]==='commercial_documents'));
 assert.deepEqual((await route({docs:[]})).body.commercialSource?.documents,[]);
 for(const input of [{unavailable:true},{wrongCount:true},{docs:[{...rows[0],opportunity_id:other}]},
  {docs:[{...rows[0],third_party_id:other}]},{docs:[{...rows[0],organization_id:other}]},{docs:[rows[0],rows[0]]}]){
  const incomplete=await route(input);
  assert.equal(incomplete.status,200);
  assert.equal(incomplete.body.commercialSource,null);
 }
});

test('the mounted AVV dossier links exact read-only quotes and orders to their detail workspaces independently of pagination in FR and EN',async()=>{
 const {body}=await route();
 const links:string[]=[];
 const wrapper=({children,title,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>React.createElement('section',null,title,children,action);
 const link=({href,children}:React.PropsWithChildren<{href:string}>)=>{links.push(href);return React.createElement('a',{href},children);};
 function render(language:'FR'|'EN',data:Record<string,unknown>,flags:{switching?:boolean;refetch?:boolean;cached?:boolean}={}){
  links.length=0;
  const mocks:Record<string,unknown>={
   'next/link':{default:link},'@tanstack/react-query':{useQuery:({queryKey:[key]}:{queryKey:string[]})=>key==='p6-avv'?
    {isSuccess:true,isFetching:flags.refetch,isFetchedAfterMount:!flags.cached,data}:{isSuccess:false}},
   './P6TenantContext':{useP6Tenant:()=>({active:{id:tenant,slug},allowedModules:['commerce'],switching:flags.switching})},
   './p6SelectorLanguage':{useP6SelectorLanguage:()=>language},
   './P6Primitives':{P6Button:'button',P6Accordion:wrapper,P6Drawer:wrapper,P6CoverageNotice:wrapper,P6EmptyState:wrapper},
   './P6DataTable':{P6DataTable:({rows,columns,emptyTitle,canCopy,canExport}:{rows:sources.AvvCommercialDocument[];
    columns:{render?:(row:sources.AvvCommercialDocument)=>React.ReactNode;value:(row:sources.AvvCommercialDocument)=>React.ReactNode}[];
    emptyTitle:string;canCopy:boolean;canExport:boolean})=>{
     assert.equal(canCopy,false);assert.equal(canExport,false);
     return React.createElement('section',null,rows.length?rows.map(row=>React.createElement('p',{key:row.id},...columns.map(column=>column.render?.(row)??column.value(row)))):emptyTitle);
   }},
   './p6CommercialDocumentsCopy':documentCopy,'@/lib/business/avvCommercialDocuments':sources,'@/lib/business/commerceContinuity':continuity,
   '@/lib/business/avvDossierCopy':labels,'@/components/commerce/CommerceExportPolicy':{CommerceExportPolicy:wrapper},
  };
  const exported={} as {P6AvvDossier:React.ComponentType<{orgId:string;opportunityId:string;onClose:()=>void;command:()=>void}>};
  new Function('require','exports',uiCode)((key:string)=>mocks[key]??(key.startsWith('.')||key.startsWith('@/')?{}:fallback(key)),exported);
  return renderToStaticMarkup(React.createElement(exported.P6AvvDossier,{orgId:slug,opportunityId:opportunity,onClose:()=>{},command:()=>assert.fail('read only')}));
 }
 const en=render('EN',body);
 assert.match(en,/Linked quotes and orders/);
 assert.match(en,/Business document QUOTE-01.*Quote.*Active/);
 for(const row of rows){
  const href=links.find(value=>value.includes(row.id));
  assert.ok(href);
  const url=new URL(href,'https://example.invalid');
  assert.equal(url.pathname,`/${slug}/commerce/workflow`);
  assert.equal(url.searchParams.get('documentSearch'),row.reference);
  assert.equal(url.searchParams.get('type'),row.document_type);
  assert.equal(url.searchParams.get(row.document_type==='quote'?'costingQuoteId':'orderSheetId'),row.id);
  assert.ok(!url.searchParams.has('documentOffset'));
 }
 const consumer=read('src/components/p6/P6CommercialDocuments.tsx');
 assert.match(consumer,/linkedQuoteId&&<P6CostingSheet[^>]+quoteId=\{linkedQuoteId\}/);
 assert.match(consumer,/linkedOrderId&&<P6OrderSheet[^>]+orderId=\{linkedOrderId\}/);
 assert.match(render('FR',body),/Devis et commandes liés/);
 const empty=render('EN',{...body,commercialSource:{tenant,opportunity,documents:[]}});
 assert.match(empty,/No linked quotes or orders/);
 const unavailable=render('FR',{...body,commercialSource:{...body.commercialSource,opportunity:other}});
 assert.match(unavailable,/Documents liés indisponibles/);
 for(const flags of [{switching:true},{refetch:true},{cached:true}])assert.doesNotMatch(render('EN',body,flags),/QUOTE-01|ORDER-01/);
});
