import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {resourceTimeExactMonth} from '../../src/lib/hr/resourceTimeProjects.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {nexaApprovedTimeMatches,nexaDemoEmployee,nexaStaffingProject,nexaTimeProject,readNexaCapacityScope,readNexaFounderProjection,readNexaFounderRecord} from '../../src/lib/hr/nexaFounderRecords.ts';

const id='10101010-1010-4010-8010-101010101010';
const time={id,project_id:nexaTimeProject,activity_date:'2026-11-25',hours:2,currency:'EUR',cost:160};
const resource={id,employee_number:'EMP-000001',first_name:'Prénom',last_name:'Nom',assignment_id:id};

test('strict receipt rejects sensitive or out-of-scope fields and preserves authorized amounts',()=>{
 assert.deepEqual(readNexaFounderProjection(time,'approved-time'),time);
 assert.deepEqual(readNexaFounderProjection(resource,'resource'),resource);
 for(const row of [{...time,loaded_hourly_rate:80},{...time,activity_date:'2026-11-26'},{...time,project_id:nexaStaffingProject},{...time,currency:null}]){
  assert.throws(()=>readNexaFounderProjection(row,'approved-time'),/UNAVAILABLE/);
 }
 assert.throws(()=>readNexaFounderProjection({...resource,salary:999},'resource'),/UNAVAILABLE/);
 assert.throws(()=>readNexaFounderProjection({...resource,employee_number:'EMP-000002'},'resource'),/UNAVAILABLE/);
});

test('permission denial remains distinct from no result or an unavailable projection',async()=>{
 await assert.rejects(readNexaFounderRecord(async()=>({data:null,error:{code:'42501'}}),'resource'),/DENIED/);
 await assert.rejects(readNexaFounderRecord(async()=>({data:null,error:{code:'PGRST202'}}),'resource'),/UNAVAILABLE/);
 assert.equal(await readNexaFounderRecord(async(name,args)=>{
  assert.equal(name,'p6one_demo_nexa_founder_record');
  assert.equal(args.p_project_id,nexaTimeProject);
  assert.equal(args.p_section,'approved-time');
  return {data:null,error:null};
 },'approved-time'),null);
});

test('Staffing scope requires a coherent project, resource and period',()=>{
 const orgProject=nexaStaffingProject;
 assert.deepEqual(readNexaCapacityScope(new URLSearchParams()),{valid:true,from:'2027-03-01',to:'2027-03-05'});
 assert.equal(readNexaCapacityScope(new URLSearchParams({projectId:orgProject,charge_resource:nexaDemoEmployee,charge_from:'2027-03-01',charge_to:'2027-03-05'})).valid,true);
 for(const filter of ['projectId=another','resource=another','charge_from=2027-03-01','charge_from=2027-03-07&charge_to=2027-03-01','charge_from=2027-03-01&charge_to=2027-03-05&absence_from=2027-03-01','projectId=all&projectId=other']){
  assert.equal(readNexaCapacityScope(new URLSearchParams(filter)).valid,false,filter);
 }
});
test('The authorized time receipt participates once and only if all active filters match',()=>{
 const filters={project:'project:'+nexaTimeProject,period:'month:2026-11',resource:id,status:'approved',search:'EMP-000001',currency:'EUR',valuation:'COMPLETE',coverage:'complete'};
 assert.equal(nexaApprovedTimeMatches(time,resource,filters),true);
 for(const change of [{project:'project:'+nexaStaffingProject},{resource:nexaDemoEmployee},{period:'month:2026-10'},{period:'invalid'},{currency:'USD'},{status:'rejected'},{search:'another'}]){
  assert.equal(nexaApprovedTimeMatches(time,resource,{...filters,...change}),false);
 }
 assert.equal(nexaApprovedTimeMatches(time,null,filters),false);
 assert.equal(nexaApprovedTimeMatches({...time,cost:null},resource,filters),false);
});

test('native Time view distinguishes an approved row, a filtered-out row and a denied source',()=>{
 const file=readFileSync('src/components/hr/NexaFounderRecordViews.tsx','utf8');
 const js=ts.transpileModule(file,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url);
 type C=React.PropsWithChildren<{title?:React.ReactNode;subtitle?:React.ReactNode;action?:React.ReactNode;description?:React.ReactNode}>;
 const block=({title,subtitle,action,description,children}:C)=>React.createElement('section',null,title,subtitle,description,children,action);
 const modules={
  'next/link':{default:({children,href}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  '@tanstack/react-query':{useQuery:({queryKey}: {queryKey:string[]})=>queryKey[2]==='resource'?{data:resource}:testRead},
  '@/lib/AuthContext':{useAuth:()=>({rawUser:{id}})},
  '@/lib/supabase/client':{createClient:()=>({})},
  '@/lib/hr/nexaFounderRecords':{nexaApprovedTimeMatches,nexaStaffingProject,nexaTimeProject},
  '@/lib/hr/resourceTimeProjects':{resourceTimeExactMonth},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>'FR'},
  '@/components/layout/BusinessLocalNav':{BusinessWorkflowNav:()=>null},
  './HrReferenceUi':{ResourceWorkflowSelector:({label,value}:{label:string;value:string})=>React.createElement('p',null,label+': '+value)},
  './ResourceChartCard':{ResourceTimeProjectHoursChart:({title,points,allowDataTransfer}:{
    title:string;points:Array<{name:string;hours:number}>;allowDataTransfer?:boolean;
  })=>React.createElement('figure',{'data-transfer':allowDataTransfer},title,points.map(point=>point.name+': '+point.hours+' h'))},
  '@/components/ui/PageHelp':{default:()=>null},
  './ResourceKpiCard':{ResourceKpiCard:({label,value}:{label:string;value:string|null})=>React.createElement('span',null,label+': '+(value??'Mesure non disponible'))},
  '@/lib/p6-ui/formatters':{formatP6Currency:(n:number)=>n+' EUR',formatP6Date:(d:string)=>d,formatP6Number:(n:number)=>String(n)},
  '@/components/golden/GoldenPage':{},
  '@/lib/hr/resourceSkillMatrixPresentation':{},
  '@/components/p6/P6Primitives':{
   P6CoverageNotice:block,P6PageHeader:block,P6EmptyState:block,P6FilterBar:block,P6Button:block,P6Loading:block,P6Drawer:block,P6KpiGrid:block,
   P6PageShell:({composition,children}:React.PropsWithChildren<{composition:{header:React.ReactNode;scope:React.ReactNode;kpis:React.ReactNode;selector:React.ReactNode}}>)=>React.createElement('main',null,composition.header,composition.kpis,composition.scope,composition.selector,children),
   P6PropertyGrid:({items}:{items:{label:string;value:string}[]})=>React.createElement('div',null,items.map(item=>item.label+': '+item.value).join(' ')),
  },
  './ResourceDataTable':{ResourceDataTable:({rows,columns}:{rows:unknown[];columns:{value:(row:unknown)=>string}[]})=>React.createElement('div',null,rows.map(row=>columns.map(column=>column.value(row)).join(' ')))},
 } as Record<string,unknown>;
 let testRead:{data?:typeof time;error?:Error}={data:time};
 const exports={} as typeof import('../../src/components/hr/NexaFounderRecordViews');
 new Function('require','exports',js)((name:string)=>modules[name]??require(name),exports);
 const render=(period:string,view:Parameters<typeof exports.NexaFounderTimeRegister>[0]['view']='entries')=>renderToStaticMarkup(React.createElement(exports.NexaFounderTimeRegister,{
   orgId:'nexa-conseil',filters:{search:'',status:'all',resource:'all',project:'all',period,currency:'all',valuation:'all',coverage:'all'},
   onChange:()=>{},detail:'summary-project:'+nexaTimeProject,onDetail:()=>{},view,onViewChange:()=>{},
 }));
 assert.match(render('all'),/2026-11-25 2 h 160 EUR/);
 assert.match(render('all'),/Ouvrir Finance|Ouvrir Pilotage/);
 assert.match(render('all'),/Heures approuvées: 2 h/);
 assert.match(render('all'),/Coût valorisé: 160 EUR/);
 assert.match(render('all'),/Heures en attente: Mesure non disponible/);
 const october=render('month:2026-10');
 assert.match(october,/Aucun pointage dans les filtres sélectionnés/);
 assert.doesNotMatch(october,/160 EUR|Pointage approuvé/);
 const chart=render('month:2026-11','graphs');
 assert.match(chart,/Espace Temps: graphs/);
 assert.match(chart,/data-transfer="false">Heures approuvées par projetPRJ-2026-001: 2 h/);
 assert.doesNotMatch(chart,/Pointage approuvé<|2026-11-25 2 h 160 EUR/);
 assert.doesNotMatch(render('month:2026-10','graphs'),/data-transfer=/);
 assert.match(render('all','validations'),/Une session métier habilitée est requise/);
 const record=renderToStaticMarkup(React.createElement(exports.NexaFounderResourceDirectory,{
   orgId:'nexa-conseil',selected:id,onSelect:()=>{},search:'',onSearch:()=>{},
 }));
 assert.ok(record.includes('/nexa-conseil/projects/'+nexaStaffingProject+'?view=team&amp;projectStaffingAssignment='+id));
 testRead={error:Error('NEXA_PROJECTION_DENIED')};
 const restricted=render('all');
 assert.match(restricted,/Accès restreint/);
 assert.doesNotMatch(restricted,/Aucun pointage dans les filtres sélectionnés|0 h/);
});
