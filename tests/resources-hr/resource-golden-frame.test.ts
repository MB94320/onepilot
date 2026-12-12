import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {p6ExportDisplayValue} from '../../src/lib/p6-ui/exportDisplay.ts';
import {getP6AnalyticsCopy} from '../../src/lib/p6-ui/analyticsCopy.ts';
import {staffingAssignmentCopy} from '../../src/lib/hr/staffingAssignmentCopy.ts';
import {staffingNeedCopy} from '../../src/lib/hr/staffingNeedCopy.ts';
import {staffingRecordId,staffingRecordUnavailable,visibleStaffingNeed} from '../../src/lib/hr/staffingRecordNavigation.ts';
import {staffingNeedsSkillScope,staffingSkillSourceDefaults} from '../../src/lib/hr/staffingSkillNavigation.ts';

function load(path:string,dependencies:Record<string,unknown>){
 const require=createRequire(import.meta.url),exports:Record<string,unknown>={};
 const source=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports',source)((name:string)=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),exports);return exports;
}
test('shared chart retains its full readout and visual copy by default; compact data mode is explicit',()=>{
 const calls:Record<string,unknown>[]=[];
 const dependencies={
  '@/lib/p6-ui/exportDisplay':{p6ExportDisplayValue},
  '@/components/golden/GoldenPage':{goldenPanelClassName:'golden'},
  '@/components/projects/ProjectVisualActions':{default:(props:Record<string,unknown>)=>{calls.push(props);return React.createElement('nav',null,props.betweenActions as React.ReactNode);}},
  '@/components/ui/DataExportMenu':{default:({disabled}:{disabled:boolean})=>React.createElement('button',{disabled},'Export source')},
  './P6FullscreenSurface':{P6FullscreenSurface:({children}:{children:React.ReactNode})=>React.createElement('section',null,children),useP6SurfaceLayout:()=>({expanded:false,availableHeight:0})},
  './P6ChartFormatting':{P6ChartUnitContext:React.createContext({})},
  './P6Primitives':{P6EmptyState:()=>null},
  './P6ChartComposition':{P6ChartReadout:()=>React.createElement('p',null,'Full canonical readout'),P6DonutPlot:()=>null},
  './P6ChartPlot':{P6ChartPlot:({children}:{children:React.ReactNode})=>children},
  '@/lib/p6-ui/chartPresentation':{p6RadarComplete:()=>true},
  '@/lib/p6-ui/analyticsCopy':{getP6AnalyticsCopy},
  './p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
 };
 const Card=load('src/components/p6/P6ChartCard.tsx',dependencies).P6ChartCard as React.ComponentType<Record<string,unknown>>;
 const props={title:'Capacity',description:'Period',exportConfig:{type:'line',data:[{name:'W1',hours:8}],nameKey:'name',series:[{key:'hours',label:'Hours',color:'#111'}]},children:React.createElement('p',null,'Actual plot')};
 const original=renderToStaticMarkup(React.createElement(Card,props));
 assert.match(original,/Full canonical readout/);assert.match(original,/Actual plot/);assert.match(original,/<button>Export source<\/button>/);assert.equal(calls[0].copyData,undefined);assert.equal(calls[0].canCopy,true);
 const compact=renderToStaticMarkup(React.createElement(Card,{...props,readoutContent:React.createElement('p',null,'Bounded summary'),copyData:'Hours\n8',canCopy:false,canExport:false}));
 assert.match(compact,/Bounded summary/);assert.doesNotMatch(compact,/Full canonical readout/);assert.match(compact,/<button disabled="">Export source<\/button>/);assert.match(compact,/Actual plot/);assert.equal(calls[1].canCopy,false);assert.equal(calls[1].copyData,'Hours\n8');
 const noRows={...props,exportConfig:{...props.exportConfig,type:'matrix',data:[]}};
 assert.doesNotMatch(renderToStaticMarkup(React.createElement(Card,noRows)),/Actual plot/);
 assert.match(renderToStaticMarkup(React.createElement(Card,{...noRows,renderEmptyContent:true})),/Actual plot/);
});

test('RH table cannot copy or export through READ, explicit false, or empty-data states',()=>{
 let canExport=false;const calls:Record<string,unknown>[]=[];
 const Table=load('src/components/hr/ResourceDataTable.tsx',{'@/components/p6/P6DataTable':{P6DataTable:(props:Record<string,unknown>)=>{calls.push(props);return null;}},'./ResourceCapabilities':{useResourceCapabilities:()=>({canExport})}}).ResourceDataTable as React.ComponentType<Record<string,unknown>>;
 const props={label:'Resources',rows:[{id:'canonical'}],columns:[]};
 renderToStaticMarkup(React.createElement(Table,props));assert.equal(calls[0].canExport,false);assert.equal(calls[0].canCopy,false);
 canExport=true;renderToStaticMarkup(React.createElement(Table,{...props,canExport:false,canCopy:false}));assert.equal(calls[1].canCopy,false);assert.equal(calls[1].canExport,false);
 renderToStaticMarkup(React.createElement(Table,{...props,rows:[]}));assert.equal(calls[2].canCopy,false);
 renderToStaticMarkup(React.createElement(Table,props));assert.equal(calls[3].canCopy,true);assert.equal(calls[3].canExport,true);assert.equal(calls[3].copyMode,'data');assert.equal(calls[3].initialDensity,'compact');
});

test('a prerequisite on the primary submission leaves the valid draft action available',()=>{
 const DraftContext=React.createContext({});
 const Shell=load('src/components/hr/ResourceFormShell.tsx',{
  '@/components/p6/P6FormDraftContext':{P6FormDraftContext:DraftContext,useP6FormDraftScope:()=>({context:{},hasInvalidDateDraft:false})},
  '@/components/p6/P6Primitives':{P6Drawer:({children}:{children:React.ReactNode})=>children},
  '@/components/p6/useP6DirtyGuard':{useP6CanonicalDirtyGuard:()=>({canDiscard:async()=>true})},
  '@/components/p6/P6FormFooter':{P6FormFooter:({disabled,disabledReason,secondaryActions}:{disabled:boolean;disabledReason?:string;secondaryActions:React.ReactNode})=>
   React.createElement('footer',null,secondaryActions,React.createElement('button',{disabled,title:disabledReason},'Envoyer'))},
 }).ResourceFormShell as React.ComponentType<Record<string,unknown>>;
 const props={
  title:'Absence',description:'Test',onClose:()=>{},onSubmit:()=>{},dirty:true,busy:false,valid:true,submitLabel:'Envoyer',submitValue:'submitted',
  secondaryActions:(_id:string,{disabled}:{disabled:boolean})=>React.createElement('button',{disabled},'Brouillon'),
 };
 const initial=renderToStaticMarkup(React.createElement(Shell,props));
 assert.match(initial,/<button>Brouillon<\/button><button>Envoyer<\/button>/);
 const primaryBlocked=renderToStaticMarkup(React.createElement(Shell,{...props,primaryDisabledReason:'Justificatif requis'}));
 assert.match(primaryBlocked,/<button>Brouillon<\/button><button disabled="" title="Justificatif requis">Envoyer<\/button>/);
 const bothBlocked=renderToStaticMarkup(React.createElement(Shell,{...props,valid:false,disabledReason:'Période requise',primaryDisabledReason:'Justificatif requis'}));
 assert.match(bothBlocked,/<button disabled="">Brouillon<\/button><button disabled="" title="Période requise">Envoyer<\/button>/);
});

test('Golden header renders help before secondary and primary actions in DOM order',()=>{
 const file='src/components/golden/GoldenPage.tsx';
 const source=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const header=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='GoldenHeader');
 assert.ok(header);
 const javascript=ts.transpileModule(header.getText(source),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports:Record<string,unknown>={};
 new Function('require','exports','p6Typography',javascript)(createRequire(import.meta.url),exports,{pageTitle:'title'});
 const Header=exports.GoldenHeader as React.ComponentType<Record<string,unknown>>;
 const button=(label:string)=>React.createElement('button',null,label);
 const rendered=renderToStaticMarkup(React.createElement(Header,{title:'Ressources',helpAction:button('Aide'),actions:button('Historique'),primaryAction:button('Nouveau'),guidance:React.createElement('p',null,'Repère métier')}));
 const slots=[...rendered.matchAll(/data-p6-header-slot="([^"]+)"/g)].map(match=>match[1]);
 assert.deepEqual(slots,['help','secondary','primary']);
 assert.ok(rendered.indexOf('>Aide<')<rendered.indexOf('>Historique<')&&rendered.indexOf('>Historique<')<rendered.indexOf('>Nouveau<'));
 assert.match(rendered,/<p>Repère métier<\/p>/);
});

test('structured Golden shell renders every slot in canonical DOM order',()=>{
 const path='src/components/p6/P6Primitives.tsx';
 const source=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const selected=source.statements.filter(node=>ts.isFunctionDeclaration(node)&&node.name?.text==="P6PageShell"||ts.isVariableStatement(node)&&node.declarationList.declarations.some(declaration=>["PageActionsContext","PageActionsOutletContext","pageSlots"].includes(declaration.name.getText(source))));
 assert.equal(selected.length,4);
 const javascript=ts.transpileModule(selected.map(node=>node.getText(source)).join('\n'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports:Record<string,unknown>={};
 new Function('require','exports','createContext','useState',javascript)(createRequire(import.meta.url),exports,React.createContext,React.useState);
 const Shell=exports.P6PageShell as React.ComponentType<Record<string,unknown>>;
 const marker=(tag:string,label:string)=>React.createElement(tag,null,label);
 const full=renderToStaticMarkup(React.createElement(Shell,{composition:{selector:marker('select',''),scope:marker('details','Périmètre'),form:marker('form','Saisie'),header:marker('h1','Titre'),navigation:marker('nav','Navigation'),kpis:marker('article','KPI')}},marker('p','Registre')));
 const slots=(html:string)=>[...html.matchAll(/data-p6-page-slot="([^"]+)"/g)].map(match=>match[1]);
 assert.deepEqual(slots(full),['navigation','header','form','kpis','scope','selector','content']);
 assert.equal((full.match(/<nav>/g)??[]).length,1);
 assert.equal((full.match(/<select>/g)??[]).length,1);
 const partial=renderToStaticMarkup(React.createElement(Shell,{composition:{header:marker('h1','Titre'),form:false}},marker('p','Registre')));
 assert.deepEqual(slots(partial),['header','content']);
 const legacy=renderToStaticMarkup(React.createElement(Shell,null,marker('h1','Titre')));
 assert.deepEqual(slots(legacy),[]);
});

test('Staffing direct creation mounts the same guarded form as its own register',()=>{
 const button=({children,disabled}:{children:React.ReactNode;disabled?:boolean})=>React.createElement('button',{disabled},children);
 const dialog=()=>React.createElement('div',{role:'dialog'},'Saisie canonique');
 for(const [kind,form] of [['Needs','NeedForm'],['Assignments','AssignmentForm']] as const){
  const name='ResourceStaffing'+kind,path='src/components/hr/'+name+'.tsx';
  const source=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const declaration=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text===name);
  assert.ok(declaration);
  const js=ts.transpileModule(declaration.getText(source),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
  const render=(canWrite:boolean,openCreateOnMount:boolean,canonicalRequirementsAvailable=true,language='FR',period?:{from:string;to:string;error:string|null},canRead=true)=>{
   const exports:Record<string,unknown>={};
   const dependencies={
    useState:React.useState,useRef:React.useRef,useEffect:React.useEffect,
    useResourceCapabilities:()=>({canRead,canWrite}),
    useP6Tenant:()=>({active:{id:'qa'},allowedModules:['resources']}),
    useQuery:()=>({data:{needs:[],rows:[],people:[],projects:[],roles:[],canonicalRequirementsAvailable}}),
    useQueryClient:()=>({invalidateQueries:async()=>{}}),
    useP6SelectorLanguage:()=>language,
    useSearchParams:()=>new URLSearchParams(),
    useWorkspaceQuery:(initial:Record<string,string>)=>[initial,()=>{}],
    staffingNeedCopy,staffingAssignmentCopy,staffingRecordId,staffingRecordUnavailable,visibleStaffingNeed,staffingNeedsSkillScope,staffingSkillSourceDefaults,
    clearStaffingCandidateAssignment:{},
    P6PageActions:({children}:{children:React.ReactNode})=>children,
    P6Button:button,P6DataTable:()=>null,
    P6EmptyState:({title,action}:{title:string;action:React.ReactNode})=>React.createElement('div',{role:'status'},title,action),
    P6CoverageNotice:({title,children}:{title:string;children:React.ReactNode})=>React.createElement('div',{role:'status'},title,children),
    [form]:dialog,
   };
   new Function('require','exports',...Object.keys(dependencies),js)(createRequire(import.meta.url),exports,...Object.values(dependencies));
   return renderToStaticMarkup(React.createElement(exports[name] as React.ComponentType<Record<string,unknown>>,{orgId:'qa',organizationId:'qa',openCreateOnMount,period,onClearPeriod:()=>{}}));
  };
  assert.match(render(true,true),/role="dialog"/);
  assert.doesNotMatch(render(true,false),/role="dialog"/);
  assert.doesNotMatch(render(false,true),/role="dialog"/);
  assert.match(render(false,true),/<button disabled="">/);
  if(kind==="Needs"){
   assert.doesNotMatch(render(true,true,false),/role="dialog"/);
   assert.match(render(true,true,false),/role="status"[^>]*>[^<]*Les exigences canoniques sont indisponibles/);
   assert.match(render(true,true,false,'EN'),/role="status"[^>]*>[^<]*Canonical requirements are unavailable/);
  }else{
   assert.doesNotMatch(render(true,true,true,'EN',undefined,false),/role="dialog"/);
   const invalid={from:'',to:'',error:'invalid'};
   const denied=render(true,true,true,'EN',invalid);
   assert.match(denied,/Invalid assignment period/);
   assert.match(denied,/Clear period filter/);
   assert.doesNotMatch(denied,/role="dialog"|New assignment/);
  }
 }
});

test("Time and Onboarding alerts use canonical Golden blocks", () => {
  const time = readFileSync("src/components/hr/HrTimeActivitiesPage.tsx", "utf8");
  const timeAlerts = time.slice(time.indexOf("function AlertsPanel("));
  assert.match(timeAlerts, /<GoldenAlertsShell>[\s\S]*semantic="alert-summary"[\s\S]*semantic="alert"[\s\S]*semantic="recommendation"[\s\S]*<\/GoldenAlertsShell>/);
  assert.match(timeAlerts, /<AlertsPanel entries=\{entries\} onOpen=\{timeAlert=>setWorkspace\(\{timeAlert,timeAlertEntry:''\}\)\}/);
  assert.match(timeAlerts, /selectedAlert\?resourceTimeAlerts\(entries,getHours,getRate\)\.rows\[selectedAlert\]:null/);
  assert.match(timeAlerts, /rows=\{alertEntries\} canCopy=\{false\} canExport=\{false\}/);
  assert.match(timeAlerts, /const closeTimeAlert=\(\)=>setWorkspace\(\{timeAlert:'',timeAlertEntry:''\}\)/);
  assert.match(timeAlerts, /onClose=\{closeTimeAlert\}/);
  assert.doesNotMatch(time, /function DecisionPanel/);

  const onboarding = readFileSync("src/components/hr/HrOnboardingPage.tsx", "utf8");
  const onboardingAlerts = onboarding.slice(onboarding.indexOf('<GoldenBlock semantic="alert"'));
  assert.match(onboardingAlerts, /title="Points à traiter" counter=\{alertRows\.length\}/);
  assert.match(onboardingAlerts, /<P6Button\b[^>]*onClick=\{\(\)=>setSelected\(row\)\}>Ouvrir le plan/);
  assert.match(onboardingAlerts, /<P6EmptyState title="Aucun point à traiter"/);
});
