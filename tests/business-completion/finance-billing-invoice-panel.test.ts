import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

const compiled=ts.transpileModule(readFileSync('src/components/finance/FinanceBillingInvoicePanel.tsx','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
}).outputText;
const fallback=createRequire(import.meta.url);
type Props={organizationId:string;reference:string;actorId:string;language:'FR'|'EN'};

function renderPanel(status:'pending'|'ready'|'error',code?:string){
 const stub={
  '@tanstack/react-query':{
   useQuery:()=>({isPending:status==='pending',isError:status==='error',error:code?{code}:null}),
   useMutation:()=>({}),
  },
  '@/components/golden/GoldenPage':{goldenInputClassName:''},
  '@/components/p6/P6Primitives':{
   P6Button:'button',
   P6SectionCard:({children}:{children:React.ReactNode})=>React.createElement('section',null,children),
  },
  '@/lib/finance/billingDraftPdf':{},
  '@/lib/p6-ui/formatters':{},
  '@/lib/supabase/client':{createClient:()=>assert.fail('The SSR fixture does not access Supabase')},
 };
 const exports:{FinanceBillingInvoicePanel?:React.ComponentType<Props>}={};
 new Function('require','exports',compiled)((name:keyof typeof stub)=>stub[name]??fallback(name),exports);
 assert.ok(exports.FinanceBillingInvoicePanel);
 return renderToStaticMarkup(React.createElement(exports.FinanceBillingInvoicePanel,{
  organizationId:'tenant',reference:'BFA-2026-001',actorId:'actor',language:'FR',
 }));
}

test('mounts the invoice control only after a capability response',()=>{
 assert.equal(renderPanel('pending'),'');
 assert.match(renderPanel('ready'),/Ouvrir les documents de facturation/);
});

test('missing RPC hides the staged invoice control without masking actual denial or server errors',()=>{
 assert.equal(renderPanel('error','PGRST202'),'');
 assert.equal(renderPanel('error','42883'),'');
 for(const code of ['42501','57014']){
  const markup=renderPanel('error',code);
  assert.match(markup,/indisponibles ou à accès restreint/);
  assert.match(markup,/Relire les documents/);
 }
});
