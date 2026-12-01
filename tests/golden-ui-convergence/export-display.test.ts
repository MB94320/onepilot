import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import assert from 'node:assert/strict';
import * as XLSX from "xlsx";
import {p6ExportDisplayValue,p6WorksheetRows} from '../../src/lib/p6-ui/exportDisplay.ts';
import {p6Typography} from '../../src/lib/p6-ui/typography.ts';
import {p6ChartMotion} from '../../src/lib/p6-ui/chartStyle.ts';
import {getP6AnalyticsCopy,p6ExportFailure,p6ExportRows} from '../../src/lib/p6-ui/analyticsCopy.ts';
import {authorizeP6Export,exportDeniedMessage} from '../../src/lib/p6-ui/exportAuthorization.ts';

test('user exports localise dates without changing the source value',()=>{
  const iso='2026-12-18';
  assert.equal(p6ExportDisplayValue(iso,{kind:'date'}),'18/12/2026');
  assert.equal(p6ExportDisplayValue(iso,{kind:'date'},'en'),'2026/12/18');
  assert.equal(iso,'2026-12-18');
  assert.equal(p6ExportDisplayValue(null,{kind:'date'}),'');
  assert.match(String(p6ExportDisplayValue('2026-10-19T14:30:00Z',{kind:'date'})),/14:30/);
});
test('export feedback localises refusals without revealing raw exceptions',()=>{
  assert.equal(p6ExportRows(1,'FR',true),'1 ligne sera exportée.');
  assert.equal(p6ExportRows(1000,'EN',true),'1,000 rows will be exported.');
  assert.equal(p6ExportFailure(new Error(exportDeniedMessage),'EN'),'Export is not allowed for this scope.');
  assert.equal(p6ExportFailure(new Error('internal database context'),'EN'),'The export failed. Try again.');
});
test('user exports use declared taxonomy labels, preserving zero and unmapped values',()=>{
  assert.equal(p6ExportDisplayValue('PENDING',{kind:'status',options:[{value:'PENDING',label:'En attente'}]}),'En attente');
  assert.equal(p6ExportDisplayValue('UNKNOWN',{kind:'status'}),'UNKNOWN');
  assert.equal(p6ExportDisplayValue(0,{kind:'number'}),0);
  assert.equal(p6ExportDisplayValue(null,{kind:'number'}),'');
});
test('quantitative charts have one stable reduced-motion policy',()=>{
  assert.equal(p6ChartMotion.isAnimationActive,false);
});

test('XLSX round-trip preserves duplicate localized headings and every declared column',()=>{
 const rows=[{invoiced:0,collected:-12.5,confirmed:false,notes:'=Example',unused:'private'}];
 const columns=[
  {label:'EUR',value:(row:typeof rows[number])=>row.invoiced},
  {label:'EUR',value:(row:typeof rows[number])=>row.collected},
  {label:'Vérifié',value:(row:typeof rows[number])=>row.confirmed},
  {label:'Note',value:(row:typeof rows[number])=>row.notes},
  {label:'Absent',value:()=>undefined},
 ];
 const {values,widths}=p6WorksheetRows(rows,columns);
 const sheet=XLSX.utils.aoa_to_sheet(values);
 sheet['!cols']=widths;
 const workbook=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(workbook,sheet,'Écritures');
 const output=XLSX.read(XLSX.write(workbook,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
 const restored=output.Sheets['Écritures'];
 assert.deepEqual(XLSX.utils.sheet_to_json(restored,{header:1,defval:null}),[
  ['EUR','EUR','Vérifié','Note','Absent'],
  [0,-12.5,false,'=Example',null],
 ]);
 assert.equal(restored.D2.t,'s');
 assert.equal(restored.D2.f,undefined);
 assert.equal(widths.length,columns.length);
});

test('the shared menu authorizes Excel before loading its encoder and exporting its declared data',()=>{
 const source=readFileSync(new URL('../../src/components/ui/DataExportMenu.tsx',import.meta.url),'utf8');
 const excel=source.split('async function exportExcel()')[1]?.split('async function exportCsv()')[0]??'';
 const run=source.split('async function runExport(')[1]?.split('async function exportExcel()')[0]??'';
 const authorize=run.indexOf('await authorizeP6Export(exportPolicy)');
 const execute=run.indexOf('if (!signal.aborted) await exportCurrent(signal)');
 const load=excel.indexOf('await import("xlsx")');
 const recheck=excel.indexOf('if (signal.aborted) return');
 const assemble=excel.indexOf('p6WorksheetRows(data,columns)');
 assert.ok(authorize>=0&&execute>authorize);
 assert.match(excel,/await runExport\(async signal/);
 assert.ok(load>=0&&recheck>load&&assemble>recheck);
 assert.ok(excel.includes('XLSX.utils.aoa_to_sheet(values)'));
});

test('a pending Golden export is invalidated by a filter change, tenant navigation or unmount', () => {
 const source=readFileSync(new URL('../../src/components/p6/useP6ExportScope.ts',import.meta.url),'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const fallback=createRequire(import.meta.url);
 let pathname='/asteria/finance/facturation';
 let dependencies:readonly unknown[]=[];
 let cleanup=()=>{};
 const request={current:null as AbortController|null};
 const modules:Record<string,unknown>={
  'next/navigation':{usePathname:()=>pathname},
  react:{
   useRef:()=>request,
   useLayoutEffect(effect:()=>()=>void,next:readonly unknown[]){
    if(next.every((dependency,index)=>dependency===dependencies[index]))return;
    cleanup();
    cleanup=effect();
    dependencies=next;
   },
  },
 };
 type ExportScope={key:string;begin:()=>AbortSignal|null;finish:(signal:AbortSignal)=>void};
 const exports={} as {useP6ExportScope:(scope:string)=>ExportScope};
 new Function('require','exports',compiled)((name:string)=>modules[name]??fallback(name),exports);

 const first=exports.useP6ExportScope('2026');
 const pending=first.begin();
 assert.ok(pending);
 assert.equal(first.begin(),null);
 const unchanged=exports.useP6ExportScope('2026');
 assert.equal(unchanged.key,first.key);
 assert.equal(pending.aborted,false);

 const filtered=exports.useP6ExportScope('2025');
 assert.equal(pending.aborted,true);
 const filteredRequest=filtered.begin();
 assert.ok(filteredRequest);
 first.finish(pending);
 assert.equal(filtered.begin(),null);

 pathname='/orion/finance/facturation';
 const tenant=exports.useP6ExportScope('2025');
 assert.notEqual(tenant.key,filtered.key);
 assert.equal(filteredRequest.aborted,true);
 const previous=tenant.begin();
 assert.ok(previous);
 tenant.finish(previous);
 assert.equal(previous.aborted,false);
 const newRequest=tenant.begin();
 assert.ok(newRequest);
 cleanup();
 assert.equal(newRequest.aborted,true);
});

test('CSV authorization completes only into the download scope that is still visible',async()=>{
 const fallback=createRequire(import.meta.url);
 const compile=(relative:string)=>ts.transpileModule(readFileSync(new URL(relative,import.meta.url),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
 }).outputText;
 const actions:string[]=[];
 const artifacts:Blob[]=[];
 let pathname='/asteria/finance/facturation';
 let allowed=true;
 let release:()=>void=()=>assert.fail('No pending authorization');
 let deny:(error:Error)=>void=()=>assert.fail('No pending authorization');
 let nextRef=0;
 let nextState=0;
 let layoutDeps:readonly unknown[]=[];
 let layoutCleanup=()=>{};
 const refs:{current:unknown}[]=[];
 const states:unknown[]=[];
 const runtime={
  useRef(current:unknown){const index=nextRef++;return refs[index]??(refs[index]={current});},
  useState(initial:unknown){
   const index=nextState++;
   if(!(index in states))states[index]=initial;
   return [states[index],(value:unknown)=>{states[index]=typeof value==='function'?value(states[index]):value;}];
  },
  useLayoutEffect(effect:()=>()=>void,deps:readonly unknown[]){
   if(deps.every((dependency,index)=>dependency===layoutDeps[index]))return;
   layoutCleanup();
   layoutCleanup=effect();
   layoutDeps=deps;
  },
  useEffect(){},
  useId:()=>'export-reason',
 };
 const deps:Record<string,unknown>={
  react:runtime,'next/navigation':{usePathname:()=>pathname},'react-dom':{createPortal:(content:unknown)=>content},
  '@/components/p6/P6ExportPolicy':{useP6ExportPolicy:()=>({allowed,authorize:()=>new Promise<void>((resolve,reject)=>{release=resolve;deny=reject;})})},
  '@/lib/p6-ui/exportAuthorization':{authorizeP6Export,exportDeniedMessage},
  '@/lib/p6-ui/typography':{p6Typography},'@/components/golden/GoldenPage':{},'@/components/projects/OnepilotPdfButton':{},
  '@/lib/p6-ui/csvExport':{escapeP6CsvValue:(value:unknown)=>String(value)},
  '@/lib/p6-ui/exportDisplay':{p6WorksheetRows},'@/lib/p6-ui/analyticsCopy':{getP6AnalyticsCopy,p6ExportFailure,p6ExportRows},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
 };
 const fakeDocument={
  body:{appendChild(){}},fullscreenElement:null,
  createElement:()=>({href:'',download:'',click(){actions.push(this.download);},remove(){}}),
 };
 const evaluate=(file:string)=>{
  const exports:Record<string,unknown>={};
  new Function('require','exports','document','URL','innerWidth','innerHeight',compile(file))(
   (name:string)=>deps[name]??fallback(name),exports,fakeDocument,{createObjectURL:(blob:Blob)=>{artifacts.push(blob);return 'blob:export';}},1440,900,
  );
  return exports;
 };
 deps['@/components/p6/useP6ExportScope']=evaluate('../../src/components/p6/useP6ExportScope.ts');
 type TestElement={props:{children?:unknown;onClick?:(event:unknown)=>Promise<void>|void;role?:string}};
 const Menu=evaluate('../../src/components/ui/DataExportMenu.tsx').default as (props:Record<string,unknown>)=>TestElement;
 const render=(value:string)=>{
  nextRef=nextState=0;
  return Menu({data:[{value}],columns:[{key:'value',label:'Invoice',value:(row:{value:string})=>row.value}],fileName:'invoice'});
 };
 const trigger=(view:TestElement)=>{
  const control=(view.props.children as TestElement[])[3];
  control.props.onClick?.({stopPropagation(){},currentTarget:{closest:()=>null,getBoundingClientRect:()=>({right:500,bottom:200})}});
 };
 const csv=(view:TestElement)=>{
  const menu=(view.props.children as TestElement[])[4];
  assert.equal(menu.props.role,'group');
  const control=(menu.props.children as TestElement[])[2];
  return control.props.onClick?.(undefined);
 };

 trigger(render('old scope'));
 const outdated=csv(render('old scope'));
 const switched=render('new scope');
 assert.ok(outdated);
 assert.equal((switched.props.children as TestElement[])[4],false);
 release();
 await outdated;
 assert.deepEqual(actions,[]);

 trigger(render('new scope'));
 const current=csv(render('new scope'));
 release();
 await current;
 assert.equal(actions.length,1);
 assert.match(actions[0],/^invoice_.*[.]csv$/);
 assert.equal(artifacts.length,1);
 assert.equal(await artifacts[0].text(),'Invoice\r\nnew scope');

 const retry=(render('new scope').props.children as TestElement[])[1];
 const retryButton=(retry.props.children as TestElement[]).at(-1);
 const refused=retryButton?.props.onClick?.({stopPropagation(){}});
 deny(new Error(exportDeniedMessage));
 await refused;
 await Promise.resolve();
 assert.equal(actions.length,1);
 assert.equal((render('new scope').props.children as TestElement[])[2].props.role,'alert');

 trigger(render('new scope'));
 const pendingRevocation=csv(render('new scope'));
 assert.ok(pendingRevocation);
 allowed=false;
 render('new scope');
 deny(new Error(exportDeniedMessage));
 await pendingRevocation;
 assert.equal(actions.length,1);
 assert.equal((render('new scope').props.children as TestElement[])[2].props.role,'alert');
 assert.equal((render('different rows').props.children as TestElement[])[2],undefined);

 pathname='/orion/finance/facturation';
 assert.equal((render('new scope').props.children as TestElement[])[1],false);
 assert.equal((render('new scope').props.children as TestElement[])[2],undefined);
});
