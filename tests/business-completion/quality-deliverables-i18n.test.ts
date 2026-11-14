import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {qualityDeliverablesCopy,qualityDeliverablesHelp,qualityDeliverableStatusLabel,qualityDeliverableStatusMatches} from '../../src/components/quality/qualityDeliverablesCopy.ts';

test('the Delivery workflow covers all its views, chart definitions and help in both locales',()=>{
 const fr=qualityDeliverablesCopy(),en=qualityDeliverablesCopy(true);
 assert.equal(fr.title,'Livrables');
 assert.equal(en.title,'Deliverables');
 assert.deepEqual(['summary','pilotage','analyses','charts','alerts'].map(key=>en.views[key as keyof typeof en.views]),
  ['Summary','Register','Project analysis','Charts','Alerts']);
 assert.equal(en.charts.delay[0],'DoD — depth of delay');
 assert.ok(qualityDeliverablesHelp(true).howToAnalyze?.some(line=>line.includes('approved baseline')));
 assert.ok(qualityDeliverablesHelp(false).howToAnalyze?.some(line=>line.includes('baseline approuvés')));
 assert.equal(Object.keys(en).length,Object.keys(fr).length);
});

test('an existing French filtered URL and the normalized status work across a locale switch',()=>{
 const view=new URLSearchParams({status:'Planifié',recordId:'record-1',projectId:'project-1'});
 assert.equal(qualityDeliverableStatusMatches('planned',view.get('status')!),true);
 assert.equal(qualityDeliverableStatusMatches('completed',view.get('status')!),false);
 assert.equal(qualityDeliverableStatusMatches('planned','planned'),true);
 assert.equal(qualityDeliverableStatusMatches('planned','Planned'),true);
 assert.equal(qualityDeliverableStatusLabel('planned',true),'Planned');
 assert.equal(qualityDeliverableStatusLabel('planned'),'Planifié');
 assert.equal(qualityDeliverableStatusLabel('no_canonical_state',true),'Legacy status to review');
 assert.equal(qualityDeliverableStatusLabel('_unspecified',true),'Not provided');
 assert.equal(qualityDeliverableStatusMatches(null,'_unspecified'),true);
 assert.equal(view.get('recordId'),'record-1');
});

test('the mounted registry forwards localized labels and formatted exports while retaining raw dates and card data',()=>{
 const source=readFileSync('src/components/quality/QualityRegistry.tsx','utf8');
 const result=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS}}).outputText;
 const require=createRequire(import.meta.url);
 const output:Record<string,unknown>={};
 const raw='2026-11-13',formatted='13 Nov 2026';
 let config:Record<string,unknown>|undefined;
 const deps:Record<string,unknown>={
  '@/components/p6/P6DataTable':{P6DataTable:(props:Record<string,unknown>)=>{
   config=props;
   const card=props.renderCard as (row:Record<string,unknown>)=>React.ReactNode;
   const [row]=props.rows as Record<string,unknown>[];
   return React.createElement('section',null,String(props.label),card(row));
  }},
  '@/components/p6/P6Primitives':{P6EntityCard:({title,children}:React.PropsWithChildren<{title:string}>)=>React.createElement('article',null,title,children)},
 };
 new Function('require','exports',result)((name:string)=>deps[name]??require(name),output);
 const copy=qualityDeliverablesCopy(true);
 const row={id:'known',owner_employee_id:'protected'};
 const html=renderToStaticMarkup(React.createElement(output.QualityRegistry as React.ComponentType<Record<string,unknown>>,{
  title:copy.title,copy,rows:[row],columns:[{key:'planned',label:copy.planned,raw:()=>raw,value:()=>formatted,displayValue:()=>formatted,kind:'date'}],
  onView:()=>{},actions:()=>null,projectLabel:()=>copy.noProject,badge:()=>null,
 }));
 assert.match(html,/Deliverables/);
 assert.match(html,/Linked owner unavailable/);
 assert.doesNotMatch(html,/Ressource non accessible|Non affecté|Élément qualité/);
 const table=config!;
 const columns=table.columns as {label:string;value:(row:unknown)=>string;displayValue:(row:unknown)=>string;filter:{kind:string}}[];
 assert.equal(columns[0].label,copy.planned);
 assert.equal(columns[0].value(row),raw);
 assert.equal(columns[0].displayValue(row),formatted);
 assert.equal(columns[0].filter.kind,'date');
 assert.deepEqual(table.exportConfig,{fileName:'p6one-qualite-registre',sheetName:copy.title});
 assert.equal(table.emptyTitle,copy.empty);
});

test('the active route wires the dictionary to every Deliverables view and keeps isolated authorization and forms',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/qualite/livrables/page.tsx','utf8');
 const page=readFileSync('src/components/platform/OperationalModulePage.tsx','utf8');
 const form=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(route,/mode="deliverables"/);
 assert.match(page,/deliveryCopy=mode==='deliverables'\?qualityDeliverablesCopy\(english\):null/);
 for(const key of ['loading','unavailable','scope','summaryNote','byProject','chartLoading','alertTitle','title','create','items','completed','view']){
  assert.match(page,new RegExp('deliveryCopy(?:\\?\\.|\\.)'+key),key);
 }
 assert.match(page,/qualityDeliverableStatusMatches\(row.status,status\)/);
 assert.match(page,/copy=\{deliveryCopy\?\?undefined\}/);
 assert.match(page,/onEdit=\{query\.data\.canWrite\?/);
 assert.match(page,/helpAction=\{deliveryCopy\?<PageHelp/);
 assert.match(page,/formatP6Month\(\x60\$\{period.key\}-01\x60,\{locale:deliveryLocale\}\)/);
 assert.match(form,/table==='project_deliverables'&&english\?deliverableFormEn:null/);
 assert.match(form,/deliveryEnglish\?\.sections\[group.key\]/);
 assert.match(form,/disabled=\{!canSave\|\|fieldsLocked\|\|Boolean\(item.readonly\)\}/);
});
