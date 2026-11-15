import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {ptfClientAcceptance,validatePtfClientEvent,type PtfClientEvent} from '../../src/lib/business/ptf.ts';
import * as copy from '../../src/lib/business/ptfClientEventsCopy.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
const valid={eventType:'ACCEPTED',eventDate:'2026-10-13',evidenceMode:'QA_FIXTURE',evidenceReference:'QA-NOVA-PTF-V2',isFixture:true,comment:'QA synthétique, aucun accord réel'};
test('client event requires explicit evidence, real date, fixture label, no injected identity',()=>{
 assert.deepEqual(validatePtfClientEvent(valid),valid);
 for(const value of [{...valid,clientId:'injected'},{...valid,eventDate:'2027-02-30'},{...valid,evidenceReference:''},{...valid,isFixture:false},{...valid,comment:'Accord réel'},{...valid,evidenceReference:'REAL-REF'}])assert.throws(()=>validatePtfClientEvent(value));
});
test('internal approval and acceptance of another version do not prove client acceptance',()=>{
 assert.equal(ptfClientAcceptance([],'ptf-v2'),'NOT_RECORDED');
 const event={id:'event-a',ptf_version_id:'ptf-v1',event_type:'ACCEPTED',is_fixture:false,recorded_at:'2026-10-12T20:00:00Z'} as PtfClientEvent;
 assert.equal(ptfClientAcceptance([event],'ptf-v2'),'NOT_RECORDED');
 assert.equal(ptfClientAcceptance([{...event,ptf_version_id:'ptf-v2',is_fixture:true}],'ptf-v2'),'QA_ACCEPTED');
});
test('latest explicit client decision is authoritative without changing source arrays',()=>{
 const events=[{id:'first',ptf_version_id:'v2',event_type:'TRANSMITTED',is_fixture:false,recorded_at:'2026-10-12T20:00:00Z'},{id:'second',ptf_version_id:'v2',event_type:'REJECTED',is_fixture:false,recorded_at:'2026-10-13T20:00:00Z'}] as PtfClientEvent[];
 assert.equal(ptfClientAcceptance(events,'v2'),'REJECTED');assert.equal(events[0].id,'first');
});

test('client event messages localize the server codes and do not surface arbitrary server text',()=>{
 const error=(code:string)=>Object.assign(Error('Internal details for the server'),{code});
 assert.match(copy.ptfClientEventError(error('PTF_CLIENT_APPROVAL_REQUIRED'),'EN'),/approved internally/);
 assert.match(copy.ptfClientEventError(error('PTF_CLIENT_TRANSMISSION_REQUIRED'),'EN'),/same live or QA|its live or QA mode/);
 assert.match(copy.ptfClientEventError(error('PTF_CLIENT_DATE_INVALID'),'FR'),/entre l’approbation interne et aujourd’hui/);
 assert.match(copy.ptfClientEventError(error('GRANT_DENIED'),'EN'),/current access does not allow/);
 assert.doesNotMatch(copy.ptfClientEventError(error('UNEXPECTED'),'EN'),/Internal details/);
 assert.equal(copy.ptfClientEvidenceLabel('EMAIL_REFERENCE',false,'EN'),'Email reference');
 assert.match(copy.ptfClientEvidenceLabel('QA_FIXTURE',true,'FR'),/sans accord/);
 assert.equal(copy.ptfClientEvidenceLabel('misc',false,'EN'),'Evidence type unavailable');
});

test('the mounted client decision form keeps version, evidence and draft through validation, access changes and a refusal',async()=>{
 const source=readFileSync('src/components/p6/P6PtfClientEvents.tsx','utf8');
 const script=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url);
 const versionId='11111111-1111-4111-8111-111111111111';
 const delivery:PtfClientEvent={
  id:'delivery',ptf_version_id:versionId,quote_id:'quote',client_id:'client',event_type:'TRANSMITTED',
  event_date:'2026-10-12',evidence_mode:'QA_FIXTURE',evidence_reference:'QA-DELIVERY',is_fixture:true,
  comment:'QA delivery',recorded_by:'actor',recorded_at:'2026-10-12T20:00:00Z',reason:'Fixture',event_sequence:2,
 };
 const foreign:PtfClientEvent={...delivery,id:'foreign',ptf_version_id:'old-version',event_type:'ACCEPTED',evidence_reference:'PRIVATE OTHER VERSION'};
 const terminal:PtfClientEvent={...delivery,id:'accepted',event_type:'ACCEPTED',event_sequence:3};
 const state:unknown[]=[],controls=new Map<string,(value:string)=>void>();
 const submissions:{payload:Record<string,unknown>;reason:string}[]=[];
 type Form={dirty:boolean;valid:boolean;disabledReason?:string;submitLabel:string;onSave:()=>Promise<void>;onCancel:()=>void};
 let index=0,form:Form|undefined,language:'FR'|'EN'='EN',fail=true;
 function useState<T>(initial:T){
  const slot=index++;
  if(slot===state.length)state.push(initial);
  return [state[slot] as T,(next:T)=>{state[slot]=next;}] as const;
 }
 function dateInput(props:{name:string;'aria-label':string;value:string;onValueChange:(date:string)=>void}){
  controls.set(props.name,props.onValueChange);
  return React.createElement('input',{name:props.name,'aria-label':props['aria-label'],value:props.value,readOnly:true});
 }
 const capture=(create:typeof jsxRuntime.jsx)=>(type:React.ElementType,props:{
  name?:string;children?:React.ReactNode;onClick?:()=>void;onChange?:(event:{target:{value:string}})=>void;
 },key?:React.Key)=>{
  if(type==='button'&&typeof props.children==='string'&&props.onClick)controls.set(props.children,props.onClick);
  const change=props.onChange;
  if(props.name&&change)controls.set(props.name,value=>change({target:{value}}));
  return create(type,props,key);
 };
 function historyTable({label,rows,columns}:{label:string;rows:PtfClientEvent[];columns:{
  key:string;label:string;value:(event:PtfClientEvent)=>string;displayValue?:(event:PtfClientEvent)=>string;
 }[]}){
  const items=rows.map(event=>{
   const cells=columns.map(column=>React.createElement('div',{key:column.key},column.label,' ',column.displayValue?.(event)??column.value(event)));
   return React.createElement('dl',{key:event.id},...cells);
  });
  return React.createElement('div',null,label,...items);
 }
 const dependencies:Record<string,unknown>={
  react:{useState},'react/jsx-runtime':{...jsxRuntime,jsx:capture(jsxRuntime.jsx),jsxs:capture(jsxRuntime.jsxs)},
  '@/lib/business/ptfClientEventsCopy':copy,'@/lib/business/ptf':{ptfClientAcceptance,validatePtfClientEvent},'@/lib/p6-ui/formatters':formatters,
  './p6SelectorLanguage':{useP6SelectorLanguage:()=>language},'./P6DateInput':{P6DateInput:dateInput},
  './P6Primitives':{P6Button:'button',P6EmptyState:({title}:{title:string})=>React.createElement('p',null,title)},
  './P6BusinessBadge':{P6SemanticBadge:({label}:{label:string})=>React.createElement('span',null,label)},
  './P6BusinessForm':{P6BusinessForm:({children,...props}:React.PropsWithChildren<Form>)=>{
   form=props;
   return React.createElement('form',null,children,React.createElement('button',{disabled:!props.valid||Boolean(props.disabledReason)},props.submitLabel));
  }},
  './P6DataTable':{P6DataTable:historyTable},
 };
 const onRecord=async(payload:Record<string,unknown>,reason:string)=>{
  submissions.push({payload,reason});
  if(fail)throw Object.assign(Error('Message serveur'),{code:'PTF_CLIENT_TRANSMISSION_REQUIRED'});
 };
 const component:Record<string,React.ComponentType<Record<string,unknown>>>={};
 new Function('require','exports',script)((key:string)=>dependencies[key]??(key.startsWith('.')||key.startsWith('@/')?{}:require(key)),component);
 function render({canWrite=false,canApprove=true,events=[delivery,foreign]}:{
  canWrite?:boolean;canApprove?:boolean;events?:PtfClientEvent[];
 }={}):{html:string;form:Form|undefined}{
  index=0;
  controls.clear();
  form=undefined;
  const html=renderToStaticMarkup(React.createElement(component.P6PtfClientEvents,{versionId,version:2,canWrite,canApprove,events,onRecord}));
  return {html,form};
 }
 function trigger(key:string,value=''){const action=controls.get(key);assert.ok(action,key);action(value);}
 const baseline=render();
 assert.match(baseline.html,/Delivery and client decision · Proposal V2/);
 assert.match(baseline.html,/QA simulation · no client agreement/);
 assert.ok(baseline.html.includes(formatters.formatP6Date(delivery.event_date,{locale:'en'})));
 assert.doesNotMatch(baseline.html,/Record delivery<|PRIVATE OTHER VERSION|Référence documentaire/);
 trigger('Record client rejection');
 let view=render();
 assert.match(view.html,/Client rejection · Proposal V2/);
 assert.ok(view.html.includes(versionId));
 assert.match(view.html,/on or after the recorded delivery/);
 assert.equal(view.form?.dirty,false);
 trigger('evidenceMode','QA_FIXTURE');
 view=render();
 assert.equal(view.form?.dirty,true);
 assert.equal(view.form?.valid,false);
 assert.match(view.html,/Use a reference beginning with QA-/);
 trigger('eventDate','2026-10-14');
 trigger('evidenceReference','REAL-REF');
 trigger('comment','QA feedback');
 trigger('reason','Client decision proof');
 assert.match(render().form?.disabledReason??'',/beginning with QA-/);
 trigger('evidenceReference','QA-FEEDBACK');
 const ready=render().form;
 assert.ok(ready?.valid);
 assert.equal(ready.submitLabel,'Save client event');
 await assert.rejects(ready.onSave(),/dated on or after delivery/);
 assert.deepEqual(submissions,[{
  payload:{eventType:'REJECTED',eventDate:'2026-10-14',evidenceMode:'QA_FIXTURE',evidenceReference:'QA-FEEDBACK',isFixture:true,comment:'QA feedback'},
  reason:'Client decision proof',
 }]);
 assert.match(render().html,/QA-FEEDBACK/);
 language='FR';
 assert.match(render().html,/Refus client · PTF V2/);
 assert.match(render().html,/Enregistrer l’événement client/);
 assert.ok(render().html.includes(formatters.formatP6Date(delivery.event_date,{locale:'fr'})));
 const denied=render({canApprove:false}).form;
 assert.ok(denied);
 assert.match(denied.disabledReason??'',/Votre accès actuel/);
 await denied.onSave();
 assert.equal(submissions.length,1);
 assert.match(render().html,/QA-FEEDBACK/);
 fail=false;
 const afterRestore=render().form;
 assert.ok(afterRestore?.valid);
 await afterRestore.onSave();
 assert.equal(render().form,undefined);
 assert.equal(submissions.length,2);
 const finalized=render({canWrite:true,canApprove:true,events:[delivery,terminal]});
 assert.match(finalized.html,/Acceptée · simulation QA/);
 assert.doesNotMatch(finalized.html,/Constater la remise<|Constater l’acceptation<|Constater le refus</);
 const writeOnly=render({canWrite:true,canApprove:false,events:[]});
 assert.match(writeOnly.html,/Constater la remise/);
 assert.match(writeOnly.html,/Aucun événement client pour cette version/);
 assert.doesNotMatch(writeOnly.html,/Constater l’acceptation|Constater le refus/);
});
