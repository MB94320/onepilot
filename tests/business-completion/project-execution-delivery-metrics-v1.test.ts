import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as report from '../../src/lib/projects/deliveryMetricSeries.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import type {DeliveryProjectSource} from '../../src/lib/projects/deliveryBaseline.ts';

const asOf='2026-11-14';
const row={id:'delivery',code:'LIV-01',organization_id:'tenant',project_id:'project',actual_delivery_date:'2026-11-06',planned_date:'2026-11-05',replanned_date:'2026-12-01',first_time_right:false};
const baseline:DeliveryProjectSource={tenantId:'tenant',projectId:'project',availability:'AVAILABLE',
 baselines:[{id:'baseline-v1',version:1,validatedAt:'2026-10-10T09:00:00Z',effectiveAt:'2026-10-10T09:00:00Z',deliverables:[{id:row.id,due:'2026-11-05'}]}],
 calendar:{id:'calendar',tenantId:'tenant',timezone:'Europe/Paris',countryCode:'FR',weekendDays:[0,6],holidays:[],version:1},
};
const component=readFileSync('src/components/projects/ProjectExecutionDeliveryMetrics.tsx','utf8');
const references=readFileSync('src/components/projects/DeliveryMetricReferences.tsx','utf8');
type Sources={isFetching?:boolean;isSuccess?:boolean;isError?:boolean;data?:{sources:DeliveryProjectSource[]}};

function render(locale:string,sources:Sources,rows:Record<string,unknown>[]=[row]){
 const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022};
 const block=({children,title,description}:React.PropsWithChildren<{title?:string;description?:string}>)=>React.createElement('section',null,title,description,children);
 const dependencies:Record<string,unknown>={
  '@/components/p6/P6Primitives':{P6CoverageNotice:block,P6EmptyState:block,P6KpiGroup:block,P6SectionCard:block,
   P6KpiCard:({label,value,description}:{label:string;value:string;description:string})=>React.createElement('article',{'data-metric':label},React.createElement('strong',null,value),description)},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>locale},
  '@/lib/p6-ui/formatters':formatters,'@/lib/projects/deliveryMetricSeries':report,
  './useDeliveryMetricSources':{useDeliveryMetricSources:()=>sources},
 };
 const require=createRequire(import.meta.url);
 function loadComponent(source:string){
  const code=ts.transpileModule(source,{compilerOptions}).outputText;
  const exports:Record<string,unknown>={};
  new Function('require','exports',code)((name:string)=>dependencies[name]??require(name),exports);
  return exports;
 }
 dependencies['./DeliveryMetricReferences']=loadComponent(references);
 const {ProjectExecutionDeliveryMetrics}=loadComponent(component);
 return renderToStaticMarkup(React.createElement(ProjectExecutionDeliveryMetrics as React.ComponentType<Record<string,unknown>>,{orgId:'asteria',organizationId:'tenant',deliverables:rows,asOf}));
}

test('canonical baseline and recorded observations produce a measured zero and a working-day delay in Planning',()=>{
 const html=render('EN',{isSuccess:true,data:{sources:[baseline]}});
 assert.match(html,/Delivery performance/);
 assert.equal((html.match(/data-metric=/g)??[]).length,4);
 assert.match(html,/data-metric="Recorded deliveries"><strong>1<\/strong>/);
 assert.match(html,/data-metric="On-time delivery · OTD"><strong>0\.0 %/);
 assert.match(html,/data-metric="First-pass quality · OQD"><strong>0\.0 %/);
 assert.match(html,/data-metric="Depth of delay · DoD"><strong>1 day/);
 assert.match(html,/Recorded deliveries: 1/);
 assert.match(html,/Baseline deadlines in the calculation: 1/);
 assert.match(html,/<summary[^>]*>OTD \/ DoD source references<\/summary>/);
 assert.match(html,/<strong>LIV-01<\/strong>/);
 assert.match(html,/Applicable baseline[\s\S]*?Version 1 · baseline-v1/);
 assert.match(html,/Calendar[\s\S]*?calendar · Version 1/);
});

test('unavailable baselines do not erase recorded first-pass quality or fabricate delivery indicators',()=>{
 const html=render('FR',{isError:true});
 assert.match(html,/Sources d’exécution indisponibles/);
 assert.match(html,/<summary[^>]*>Références des mesures OTD \/ DoD<\/summary>/);
 assert.match(html,/Les baselines ne sont pas accessibles ou la source est indisponible/);
 assert.doesNotMatch(html,/baseline-v1/);
 assert.match(html,/data-metric="Ponctualité · OTD"><strong>Non mesuré/);
 assert.match(html,/data-metric="Qualité au premier passage · OQD"><strong>0,0 %/);
 assert.match(html,/data-metric="Profondeur de retard · DoD"><strong>Non mesuré/);
 assert.match(render('EN',{isFetching:true,isSuccess:true,data:{sources:[baseline]}}),/data-metric="On-time delivery · OTD"><strong>Reading approved baselines…/);
 assert.match(render('EN',{},[]),/No active deliverables in scope/);
 assert.doesNotMatch(render('EN',{isSuccess:true,data:{sources:[baseline]}},[{...row,organization_id:'other'}]),/data-metric=/);
});

test('Project 360 uses delivery measurements and provenance in Planning, and retains its Finance definitions',()=>{
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const source=ts.createSourceFile('ProjectDetailPage.tsx',project,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const mounts:ts.JsxSelfClosingElement[]=[];
 const visit=(node:ts.Node)=>{
  if(ts.isJsxSelfClosingElement(node)&&node.tagName.getText(source)==='ProjectExecutionDeliveryMetrics')mounts.push(node);
  ts.forEachChild(node,visit);
 };
 visit(source);
 assert.equal(mounts.length,1);
 const [mount]=mounts;
 assert.ok(ts.isJsxFragment(mount.parent));
 const guard=mount.parent.parent;
 assert.ok(ts.isBinaryExpression(guard)&&guard.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken);
 assert.match(guard.left.getText(source),/^tab\s*===\s*[\"']planning[\"']$/);
 assert.match(mount.getText(source),/organizationId=\{data\.organization\.id\} deliverables=\{scopedDeliverables\}/);
 assert.doesNotMatch(project,/label="OTD \/ OQD \/ DoD"/);
 assert.match(project,/title="Définitions des indicateurs"/);
});
