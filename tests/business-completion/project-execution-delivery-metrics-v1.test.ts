import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as report from '../../src/lib/projects/deliveryMetricSeries.ts';
import {readProjectPlanningCollection} from '../../src/lib/projects/projectCriticalPath.ts';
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

function render(locale:string,sources:Sources,rows:Record<string,unknown>[]=[row],complete=true,resolved?:{enabled:boolean;rows:readonly Record<string,unknown>[]}[]){
 const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022};
 const block=({children,title,description}:React.PropsWithChildren<{title?:string;description?:string}>)=>React.createElement('section',null,title,description,children);
 const dependencies:Record<string,unknown>={
  '@/components/p6/P6Primitives':{P6Button:({children}:React.PropsWithChildren)=>React.createElement('button',null,children),
   P6CoverageNotice:({children,title,action}:React.PropsWithChildren<{title:string;action?:React.ReactNode}>)=>React.createElement('section',null,title,children,action),
   P6EmptyState:block,P6KpiGroup:block,P6SectionCard:block,
   P6KpiCard:({label,value,description}:{label:string;value:string;description:string})=>React.createElement('article',{'data-metric':label},React.createElement('strong',null,value),description)},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>locale},
  '@/lib/p6-ui/formatters':formatters,'@/lib/projects/deliveryMetricSeries':report,
  './useDeliveryMetricSources':{useDeliveryMetricSources:(org:string,rows:readonly Record<string,unknown>[],enabled:boolean)=>{
   assert.equal(org,'asteria');
   resolved?.push({enabled,rows});
   return sources;
  }},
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
 return renderToStaticMarkup(React.createElement(ProjectExecutionDeliveryMetrics as React.ComponentType<Record<string,unknown>>,{orgId:'asteria',organizationId:'tenant',projectId:'project',deliverables:rows,complete,onRetry:()=>{},asOf}));
}

test('canonical baseline and recorded observations produce a measured zero and a working-day delay in Planning',()=>{
 const html=render('EN',{isSuccess:true,data:{sources:[baseline]}});
 assert.match(html,/Delivery performance/);
 assert.equal((html.match(/data-metric=/g)??[]).length,4);
 assert.match(html,/data-metric="Deliverables in scope"><strong>1<\/strong>/);
 assert.match(html,/data-metric="On-time delivery · OTD"><strong>0\.0 %/);
 assert.match(html,/data-metric="First-pass quality · OQD"><strong>0\.0 %/);
 assert.match(html,/data-metric="Depth of delay · DoD"><strong>1 day/);
 assert.match(html,/Recorded deliveries: 1/);
 assert.match(html,/Deliveries assessed by the measurement date: 1 of 1/);
 assert.match(html,/Baseline deadlines in the calculation: 1/);
 assert.match(html,/<summary[^>]*>OTD \/ OQD \/ DoD source references<\/summary>/);
 assert.match(html,/<strong>LIV-01<\/strong>/);
 assert.match(html,/Applicable baseline[\s\S]*?Version 1 · baseline-v1/);
 assert.match(html,/Calendar[\s\S]*?calendar · Version 1/);
});

test('unavailable baselines do not erase recorded first-pass quality or fabricate delivery indicators',()=>{
 const html=render('FR',{isError:true});
 assert.match(html,/Sources d’exécution indisponibles/);
 assert.match(html,/<summary[^>]*>Références des mesures OTD \/ OQD \/ DoD<\/summary>/);
 assert.match(html,/Les baselines ne sont pas accessibles ou la source est indisponible/);
 assert.doesNotMatch(html,/baseline-v1/);
 assert.match(html,/data-metric="Ponctualité · OTD"><strong>Non mesuré/);
 assert.match(html,/data-metric="Qualité au premier passage · OQD"><strong>0,0 %/);
 assert.match(html,/data-metric="Profondeur de retard · DoD"><strong>Non mesuré/);
 assert.match(render('EN',{isFetching:true,isSuccess:true,data:{sources:[baseline]}}),/data-metric="On-time delivery · OTD"><strong>Reading approved baselines…/);
 assert.match(render('EN',{},[]),/No active deliverables in scope/);
 assert.doesNotMatch(render('EN',{isSuccess:true,data:{sources:[baseline]}},[{...row,organization_id:'other'}]),/data-metric=/);
});

test('OQD date and denominator remain intelligible in both locales during a baseline refusal',()=>{
 const late={...row,first_time_right:true,first_time_right_date:'2026-11-18'};
 const fr=render('FR',{isError:true},[late]);
 assert.match(fr,/data-metric="Qualité au premier passage · OQD"><strong>Non mesuré/);
 assert.match(fr,/Livraisons évaluées à la date de mesure : 0 sur 1/);
 assert.match(fr,/Évaluation postérieure à la mesure/);
 assert.match(fr,/Date de l’évaluation[\s\S]*?18\/11\/2026/);
 assert.doesNotMatch(fr,/Baseline applicable|baseline-v1/);
 const en=render('EN',{isFetching:true},[late]);
 assert.match(en,/data-metric="First-pass quality · OQD"><strong>Not measured/);
 assert.match(en,/Deliveries assessed by the measurement date: 0 of 1/);
 assert.match(en,/Assessment after the measurement date/);
 assert.match(en,/Assessment date[\s\S]*?2026\/11\/18/);
 assert.match(en,/Reading approved baselines…/);
 assert.doesNotMatch(en,/Applicable baseline|baseline-v1/);
});

test('the fourth KPI includes planned, authorized deliverables without inventing actual deliveries',()=>{
 const planned={...row,id:'pending',code:'LIV-02',actual_delivery_date:null,first_time_right:null};
 const archived={...row,id:'archived',code:'LIV-03',archived_at:'2026-10-01'};
 const html=render('FR',{isSuccess:true,data:{sources:[]}},[planned,archived]);
 assert.match(html,/data-metric="Livrables du périmètre"><strong>1<\/strong>/);
 assert.match(html,/Livraisons enregistrées : 0/);
 assert.match(html,/data-metric="Qualité au premier passage · OQD"><strong>Non mesuré/);
 assert.match(html,/<strong>LIV-02<\/strong>/);
 assert.doesNotMatch(html,/LIV-03/);
});

test('an incomplete register or wrong project never requests baselines or renders a subset as KPI',()=>{
 const calls:{enabled:boolean;rows:readonly Record<string,unknown>[]}[]=[];
 const partial=render('EN',{isSuccess:true,data:{sources:[baseline]}},[row],false,calls);
 assert.match(partial,/The deliverable register could not be read in full/);
 assert.match(partial,/<button>Retry<\/button>/);
 assert.doesNotMatch(partial,/data-metric=|baseline-v1|No active deliverables/);
 assert.doesNotMatch(render('EN',{},[{...row,project_id:'other'}],true,calls),/data-metric=/);
 assert.deepEqual(calls,[{enabled:false,rows:[]},{enabled:false,rows:[]}]);
});

test('canonical deliverable paging validates a complete second page and rejects a lost second page',async()=>{
 const rows=Array.from({length:501},(_,i)=>({...row,id:'delivery-'+i,code:'LIV-'+i}));
 const ranges:[number,number][]=[];
 const all=await readProjectPlanningCollection(async(from,to)=>{
  ranges.push([from,to]);
  return {data:rows.slice(from,to+1),count:rows.length,error:null};
 });
 assert.deepEqual(ranges,[[0,499],[500,500]]);
 assert.equal(all.at(-1)?.code,'LIV-500');
 await assert.rejects(readProjectPlanningCollection(async(from,to)=>({data:from?[]:rows.slice(from,to+1),count:rows.length,error:null})),/incomplète/);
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
 const condition=mount.parent;
 assert.ok(ts.isConditionalExpression(condition));
 assert.equal(condition.whenTrue,mount);
 assert.match(condition.condition.getText(source),/^tab\s*===\s*[\"']planning[\"']$/);
 const staffingGuard=condition.parent;
 assert.ok(ts.isConditionalExpression(staffingGuard));
 assert.equal(staffingGuard.condition.getText(source),'taskStaffingView');
 assert.equal(staffingGuard.whenTrue.kind,ts.SyntaxKind.NullKeyword);
 assert.equal(staffingGuard.whenFalse,condition);
 assert.ok(ts.isPropertyAssignment(staffingGuard.parent));
 assert.equal(staffingGuard.parent.name.getText(source),'kpis');
 assert.equal(staffingGuard.parent.initializer,staffingGuard);
 assert.match(mount.getText(source),/organizationId=\{data\.organization\.id\} projectId=\{id\} deliverables=\{scopedDeliverables\}/);
 assert.match(mount.getText(source),/complete=\{data\.deliverablesAvailable\}/);
 assert.match(project,/readProjectPlanningCollection\(\(from,to\)=>supabase\.from\('project_deliverables'\)\.select\('\*',\{count:'exact'\}\)\s+\.eq\('organization_id',organization\.id\)\.eq\('project_id',projectId\)\.order\('id'\)\.range\(from,to\)\)\s+\.then\(data=>\(\{data,error:null\}\)\)\.catch\(\(\)=>\(\{data:null,error:null\}\)\)/);
 assert.match(project,/deliverablesAvailable:deliverables\.data!==null/);
 assert.doesNotMatch(project,/label="OTD \/ OQD \/ DoD"/);
 assert.match(project,/title="Définitions des indicateurs"/);
});
