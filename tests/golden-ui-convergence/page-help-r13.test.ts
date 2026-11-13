import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const requireFromTest = createRequire(import.meta.url);

function renderHelp(language: 'FR' | 'EN', allowedModules: string[], loading = false) {
 const source = readFileSync('src/components/ui/PageHelp.tsx', 'utf8');
 const code = ts.transpileModule(source, { compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX} }).outputText;
 const exports: { default?: React.ComponentType<Record<string,unknown>> } = {};
 const modules: Record<string, unknown> = {
  'next/link': { default: ({href,children}: React.ComponentProps<'a'>) => React.createElement('a',{href},children) },
  '@/components/golden/GoldenPage': { goldenSecondaryButtonClassName:'golden' },
  '@/components/p6/P6TenantContext': { useOptionalP6Tenant:()=>({active:{id:'tenant-id',slug:'asteria'},allowedModules,loading}) },
  '@/lib/p6-ui/shellCopy': {getShellCopy:()=>null, getShellRouteLabel:(_:unknown,href:string,fallback:string)=>href==='/projects'&&language==='EN'?'Portfolio':fallback},
  '@/components/p6/P6Primitives': {
   P6Accordion: ({id,title,children}: {id:string;title:string;children:React.ReactNode}) => React.createElement('details',{id},React.createElement('summary',null,title),children),
   P6HeaderHelp: ({title,children}: {title:string;children:React.ReactNode}) => React.createElement('section',{'aria-label':title},children),
  },
  '@/components/p6/p6SelectorLanguage': {useP6SelectorLanguage:()=>language},
  '@/lib/p6-ui/typography': {p6Typography:{}},
 };
 new Function('require','exports',code)((name: string)=>Object.hasOwn(modules,name)?modules[name]:requireFromTest(name),exports);
 const Help=exports.default!;
 return renderToStaticMarkup(React.createElement(Help,{title:'Fixture',content:{
  objective:'Purpose',audience:[],whenToUse:[],whyItMatters:'',howToRead:[],recommendedActions:[],
  workflow:[{title:'Open a record',description:'Check the source'}],commonMistakes:[],practicalExample:'',
  crossModuleLinks:[
   {label:'Projects',href:'/asteria/projects'},
   {label:'Finance',href:'/asteria/finance'},
   {label:'Other tenant',href:'/other/projects'},
   {label:'Unknown route',href:'/asteria/projects/unknown'},
   {label:'External',href:'https://example.org'},
  ],
 }}));
}

test('help chapters use real anchors with initially collapsed targets and bilingual labels',()=>{
 for(const [locale,label] of [['FR','Workflow métier'],['EN','Business workflow']] as const){
  const html=renderHelp(locale,['projects']);
  const targets=[...html.matchAll(/href="#([^"]+)"/g)].map(match=>match[1]);
  assert.ok(targets.length>=3);
  for(const target of targets)assert.ok(html.includes('<details id="'+target+'">'));
  assert.ok(html.includes(label));
  assert.ok(html.includes('Open a record'));
 }
});

test('help only links allowlisted active routes in the current tenant with effective module access',()=>{
 const html=renderHelp('EN',['projects']);
 assert.match(html,/href="[/]asteria[/]projects"><span[^>]*>Portfolio/);
 for(const href of ['/asteria/finance','/other/projects','/asteria/projects/unknown','https://example.org'])assert.ok(!html.includes('href="'+href+'"'));
 assert.ok(!renderHelp('EN',['projects'],true).includes('href="/asteria/projects"'));
});
