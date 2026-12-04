import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {authorizeP6Copy,type P6ExportPolicy} from '../../src/lib/p6-ui/exportAuthorization.ts';
import {getP6AnalyticsCopy} from '../../src/lib/p6-ui/analyticsCopy.ts';
const source=(file:string)=>readFileSync(file,'utf8');
const visualActionsPath='src/components/projects/ProjectVisualActions.tsx';
const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022};

function renderVisualActions(canCopy:boolean,policy:P6ExportPolicy|null){
 const require=createRequire(import.meta.url),exports:Record<string,unknown>={};
 const dependencies:Record<string,unknown>={
  '@/components/p6/useP6ExportScope':{useP6ExportScope:(key:string)=>({key})},
  '@/components/p6/P6ExportPolicy':{useP6ExportPolicy:()=>policy},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>'FR'},
  '@/lib/p6-ui/analyticsCopy':{getP6AnalyticsCopy},
  '@/lib/p6-ui/exportAuthorization':{authorizeP6Copy},
  '@/components/p6/P6IconButton':{default:({disabled,label,...props}:{disabled?:boolean;label:string;'data-p6-consultation-action':string})=>
   React.createElement('button',{disabled,'data-p6-consultation-action':props['data-p6-consultation-action']},label)},
  '@/components/p6/P6FullscreenSurface':{useP6FullscreenSurface:()=>({expanded:false,toggleFullscreen:()=>{}})},
 };
 const {outputText}=ts.transpileModule(source(visualActionsPath),{compilerOptions});
 new Function('require','exports',outputText)((name:string)=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),exports);
 const Actions=exports.default as React.ComponentType<{targetRef:{current:null};fileName:string;label:string;canCopy:boolean}>;
 return renderToStaticMarkup(React.createElement(Actions,{targetRef:{current:null},fileName:'scope',label:'Périmètre',canCopy}));
}

function visualHandler(name:'copyVisual'|'expandVisual',bindings:Record<string,unknown>):()=>Promise<void>{
 const ast=ts.createSourceFile(visualActionsPath,source(visualActionsPath),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const component=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='ProjectVisualActions');
 assert.ok(component&&ts.isFunctionDeclaration(component));
 const handler=component.body?.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text===name);
 assert.ok(handler);
 const {outputText}=ts.transpileModule(handler.getText(ast),{compilerOptions});
 return new Function(...Object.keys(bindings),`${outputText}\nreturn ${name};`)(...Object.values(bindings));
}

function copyHarness(options:{effectiveCanCopy?:boolean;policy?:P6ExportPolicy;copyData?:string;rejectClipboard?:boolean;onClipboardRequest?:()=>void}={}){
 const targetRef:{current:{isConnected:boolean}|null}={current:{isConnected:true}};
 const calls:string[]=[];
 const controller=new AbortController();
 let inFlight=false;
 class Item {
  readonly content:Record<string,Promise<Blob>>;
  constructor(content:Record<string,Promise<Blob>>){this.content=content;}
 }
 const run=visualHandler('copyVisual',{
  effectiveCanCopy:options.effectiveCanCopy??true,targetRef,copyData:options.copyData,exportPolicy:options.policy,
  authorizeP6Copy,ClipboardItem:Item,label:'Périmètre',fileName:'scope',
  action:{key:'scope',begin:()=>{if(inFlight)return null;inFlight=true;return controller.signal;},finish:()=>{inFlight=false;}},
  setStatus:()=>{},feedbackTimer:{current:null},setTimeout:()=>null,
  boundedCopyStep:(operation:Promise<unknown>)=>operation,
  renderTarget:async()=>{calls.push('render');return {toBlob:(done:(blob:Blob)=>void)=>done(new Blob(['test'],{type:'image/png'}))};},
  navigator:{clipboard:{
   writeText:async()=>{calls.push('text');},
   write:async(items:Item[])=>{
    options.onClipboardRequest?.();
    const mime=Object.keys(items[0].content)[0];
    const blob=await items[0].content[mime];
    if(options.rejectClipboard)throw Error('Presse-papiers bloqué');
    if(mime==='text/plain'){
     assert.equal(await blob.text(),options.copyData);
     calls.push('text');
    }else calls.push('png');
   },
  }},
  downloadPng:(blob:Blob)=>{assert.equal(blob.type,'image/png');calls.push('download');},
 });
 return {run,calls,targetRef,cancel:()=>controller.abort()};
}

test('Project requirement and staffing projections offer neither export nor a copy-to-PNG bypass',()=>{
 for(const name of ['ProjectRequirementsPanel','ProjectStaffingPanel']){
  const panel=source(`src/components/projects/${name}.tsx`);
  assert.match(panel,/canExport=\{false\} canCopy=\{false\}/);
  assert.doesNotMatch(panel,/DataExportMenu|OnepilotPdf|useProjectPdfScope|exportCSV|downloadPng/);
 }
 const table=source('src/components/p6/P6DataTable.tsx');
 assert.match(table,/const canCopyRows = ready && canCopy && visible.length > 0/);
 assert.match(table,/<ProjectVisualActions canCopy=\{canCopyRows\}/);
 assert.match(table,/<DataExportMenu data=\{visible\}[^>]+disabled=\{!ready\|\|!canExport\|\|!visible.length\}/);
 assert.match(source('docs/p6one-v18/P6ONE_EXPORT_AUTHORIZATION_MATRIX.md'),/SECURITY_EXPLICIT_EXCEPTION/);
});

test('explicitly excluded surfaces render only expand; policy refusal disables the offered copy action',()=>{
 const excluded=renderVisualActions(false,null);
 assert.doesNotMatch(excluded,/data-p6-consultation-action="copy"/);
 assert.match(excluded,/data-p6-consultation-action="expand"/);
 assert.match(renderVisualActions(true,{allowed:false,authorize:async()=>{}}),/<button disabled="" data-p6-consultation-action="copy"/);
 assert.match(renderVisualActions(true,null),/<button data-p6-consultation-action="copy"/);
});

test('guarded app expansion rechecks the exact surface without changing immediate legacy expansion or collapse',async()=>{
 function harness(authorizeExpand?:()=>Promise<void>,expanded=false){
  const controller=new AbortController();
  const targetRef={current:{isConnected:true}};
  const calls:string[]=[];
  const statuses:string[]=[];
  const run=visualHandler('expandVisual',{
   authorizeExpand,expanded,targetRef,
   toggleFullscreen:()=>calls.push('toggle'),
   action:{key:'scope',begin:()=>controller.signal,finish:()=>{}},
   feedbackTimer:{current:null},setStatus:(value:{status:string}|null)=>{if(value)statuses.push(value.status);},
   boundedCopyStep:(operation:Promise<unknown>)=>operation,
  });
  return {run,calls,statuses,targetRef,cancel:()=>controller.abort()};
 }
 const immediate=harness();
 await immediate.run();
 assert.deepEqual(immediate.calls,['toggle']);
 const collapse=harness(()=>assert.fail('Collapsing needs no fresh data'),true);
 await collapse.run();
 assert.deepEqual(collapse.calls,['toggle']);
 let release!:()=>void;
 const authorized=harness(()=>new Promise<void>(resolve=>{release=resolve;}));
 const pending=authorized.run();
 assert.deepEqual(authorized.calls,[]);
 release();
 await pending;
 assert.deepEqual(authorized.calls,['toggle']);
 const denied=harness(async()=>{throw Error('Permission revoked');});
 await denied.run();
 assert.deepEqual(denied.calls,[]);
 assert.equal(denied.statuses.at(-1),'fullscreen-error');
 const switched=harness(()=>new Promise<void>(resolve=>{release=resolve;}));
 const switching=switched.run();
 switched.cancel();
 switched.targetRef.current={isConnected:true};
 release();
 await switching;
 assert.deepEqual(switched.calls,[]);
});

test('explicit false or a fresh policy denial never renders, copies or downloads a payload',async()=>{
 const excluded=copyHarness({effectiveCanCopy:false});
 await excluded.run();
 assert.deepEqual(excluded.calls,[]);
 const policy={allowed:true,authorize:async()=>{throw Error('Droit révoqué');}};
 for(const copyData of [undefined,'Nom\tHeures']){
  const attempt=copyHarness({policy,copyData});
  await attempt.run();
  assert.deepEqual(attempt.calls,[]);
 }
});

test('an authorized live surface retains RH text copy and the PNG fallback',async()=>{
 const policy={allowed:true,authorize:async()=>{}};
 const data=copyHarness({policy,copyData:'Nom\tHeures'});
 await data.run();
 assert.deepEqual(data.calls,['text']);
 const visual=copyHarness({policy,rejectClipboard:true});
 await visual.run();
 assert.deepEqual(visual.calls,['render','download']);
});

test('data copy requests clipboard during the click and only publishes text after authorization',async()=>{
 let resolve!:()=>void;
 const authorization=new Promise<void>(complete=>{resolve=complete;});
 let clipboardRequested=false;
 const attempt=copyHarness({copyData:'Nom\tHeures',onClipboardRequest:()=>{clipboardRequested=true;},policy:{allowed:true,authorize:()=>authorization}});
 const running=attempt.run();
 assert.ok(clipboardRequested);
 assert.deepEqual(attempt.calls,[]);
 resolve();
 await running;
 assert.deepEqual(attempt.calls,['text']);
});

test('a target replaced during fresh authorization can no longer copy its old scope',async()=>{
 for(const copyData of [undefined,'Nom\tHeures']){
  let complete!:()=>void;
  const authorization=new Promise<void>(resolve=>{complete=resolve;});
  const attempt=copyHarness({policy:{allowed:true,authorize:()=>authorization},copyData});
  const running=attempt.run();
  attempt.targetRef.current={isConnected:true};
  complete();
  await running;
  assert.deepEqual(attempt.calls,[]);
 }
});

test('scope cancellation while the DOM surface stays mounted suppresses visual and text copy',async()=>{
 const table=source('src/components/p6/P6DataTable.tsx');
 const chart=source('src/components/p6/P6ChartCard.tsx');
 assert.match(table,/const copyScope=canCopyRows&&copyMode==='visual'\?JSON.stringify\(\[view,currentPage,/);
 assert.match(table,/copyScope=\{copyScope\}/);
 assert.match(chart,/copyScope=\{canCopy&&copyData===undefined\?JSON.stringify\(exportConfig\)/);
 for(const copyData of [undefined,'Nom\tHeures']){
  let complete!:()=>void;
  const authorization=new Promise<void>(resolve=>{complete=resolve;});
  let calls=0;
  const attempt=copyHarness({policy:{allowed:true,authorize:()=>{calls++;return authorization;}},copyData});
  const running=attempt.run();
  await attempt.run();
  assert.equal(calls,1);
  attempt.cancel();
  complete();
  await running;
  assert.ok(attempt.targetRef.current?.isConnected);
  assert.deepEqual(attempt.calls,[]);
 }
});

test('historical task assignments cannot inherit extraction or enter PDF scopes through the generic Project table',()=>{
 const detail=source('src/components/projects/ProjectDetailPage.tsx');
 assert.match(detail,/title="Affectations détaillées par tâche"\s+suppressExtraction/);
 assert.match(detail,/canExport=\{canExport && !suppressExtraction\}/);
 assert.match(detail,/canCopy=\{!suppressExtraction\}/);
 assert.match(detail,/useProjectPdfScope\([^\n]+,!suppressExtraction\)/);
});
