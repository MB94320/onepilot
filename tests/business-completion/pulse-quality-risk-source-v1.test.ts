import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as context from '../../src/lib/business/assistantPreparationContext.ts';
import * as topics from '../../src/lib/business/assistantTopics.ts';
import * as projectFacts from '../../src/lib/business/assistantProjectFacts.ts';
import * as quality from '../../src/lib/business/assistantQualitySource.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const tenant=id(1),project=id(2),riskId=id(3),actionId=id(4),org='asteria';
const risk={id:riskId,organization_id:tenant,project_id:project,archived_at:null,code:'RIS-3',title:'Supplier delay',description:'Not projected'};
const action={...risk,id:actionId,code:'ACT-4',title:'Confirm delivery record',source_entity_type:'risk',source_entity_id:riskId,due_date:'2026-12-12'};
const data={risks:[risk],actions:[action],people:[{name:'Private person'}]};

test('Pulse projects the exact risk and associated action only within the authorized project scope',async()=>{
 const result=quality.pulseQualitySource(data,tenant,org,project);
 assert.deepEqual(result,{
  risks:[{id:riskId,code:risk.code,title:risk.title,href:`/${org}/qualite/risques?view=pilotage&projectId=${project}&riskRecord=${riskId}`,score:null}],
  actions:[{id:actionId,code:action.code,title:action.title,href:`/${org}/qualite/risques?view=actions&projectId=${project}&riskRecord=${riskId}&riskAction=${actionId}`,dueDate:action.due_date}],
 });
 assert.equal(quality.pulseQualitySource({...data,risks:[risk,risk]},tenant,org,project),null);
 assert.equal(quality.pulseQualitySource({...data,actions:[{...action,project_id:id(6)}]},tenant,org,project),null);
 assert.equal(quality.pulseQualitySource(data,id(6),org,project),null);
 for(const row of [{...action,source_entity_id:id(6)},{...action,origin_type:'risk',origin_id:id(6)}]){
  assert.deepEqual(quality.pulseQualitySource({...data,actions:[row]},tenant,org,project)?.actions,[]);
 }
 const controller=new AbortController();
 const read=quality.readPulseQualitySource;
 assert.deepEqual(await read(org,tenant,project,controller.signal,'risk',async(url,options)=>{
  assert.equal(url,`/api/organizations/${org}/projects/${project}/quality`);
  assert.deepEqual(options,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
  return Response.json(data);
 }),result);
 await assert.rejects(read(org,tenant,project,controller.signal,'risk',async()=>new Response(null,{status:403})),/QUALITY_FORBIDDEN/);
 await assert.rejects(read(org,tenant,project,controller.signal,'risk',async()=>{
  controller.abort();return Response.json(data);
 }),{name:'AbortError'});
});

test('the priority excerpt sorts dated open actions, preserves missing measurements and does not erase unapproved critical closures',()=>{
 const items=[
  {...action,id:id(5),code:'ACT-5',source_entity_type:null,source_entity_id:null,replanned_due_date:'2026-11-01'},
  {...action,id:id(6),code:'ACT-6',status:'closed',priority:'critical',closure_validated:false,due_date:'2026-11-02'},
  {...action,id:id(7),code:'ACT-7',status:'completed',priority:'low',due_date:'2026-10-01'},
  {...action,id:id(8),code:'ACT-8',status:'planned',due_date:'2026-11-31'},
 ];
 const result=quality.pulseQualitySource({risks:[risk,{...risk,id:id(9),code:'RISK-9',impact:4,probability:3}],actions:[action,...items]},tenant,org,project,'actions');
 assert.ok(result);
 assert.deepEqual(result.risks.map(row=>row.score),[12,null]);
 assert.deepEqual(result.actions.map(row=>[row.code,row.dueDate]),[['ACT-5','2026-11-01'],['ACT-6','2026-11-02'],['ACT-4','2026-12-12'],['ACT-8',null]]);
 assert.equal(result.actions[0].href,`/${org}/qualite/actions?projectId=${project}&recordId=${id(5)}`);
});

test('the mounted Quality intention waits for a fresh project read before showing exact bilingual excerpts, without invoking inference',()=>{
 const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(compiled.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 const panel=({children,title,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>React.createElement('section',null,title,children,action);
 const link=({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children);
 const allowed=['documents','projects','quality'];
 const facts={projectId:project,code:'PRJ-2',name:'Project read fixture'};
 function render(options:{language?:string;modules?:string[];projectPending?:boolean;qualityDenied?:boolean;tenantSlug?:string;mode?:'risk'|'actions'}={}){
  const enabled=new Map<string,boolean>();
  const search=new URLSearchParams({assistant_domain:'quality',assistant_intent:options.mode==='actions'?'quality-actions':'quality-risks',assistant_project:'PRJ-2',assistant_project_read:'open'});
  const dependencies:Record<string,unknown>={
   'next/link':{default:link},'next/navigation':{useSearchParams:()=>search},
   '@tanstack/react-query':{useQuery:({queryKey:[key],enabled:active}:{queryKey:string[];enabled:boolean})=>{
    enabled.set(key,Boolean(active));
    if(key==='assistant-project-facts')return {isSuccess:true,isFetching:options.projectPending,data:{facts,engineConfigured:true}};
    if(key==='assistant-quality-risk-source')return options.qualityDenied?{isError:true,error:Error('QUALITY_FORBIDDEN')}:{isSuccess:true,data:quality.pulseQualitySource(data,tenant,org,project,options.mode)};
    return {};
   },useMutation:()=>assert.fail('No inference for the Quality excerpt')},
   '@/components/p6/P6Primitives':{P6Button:'button',P6CoverageNotice:panel,P6PropertyGrid:()=>null},
   '@/components/hr/HrReferenceUi':{HrSectionCard:panel},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>options.language??'EN'},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[readWorkspaceQuery(search,defaults),()=>{}]},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:tenant,slug:options.tenantSlug??org},allowedModules:options.modules??allowed})},
   '@/lib/business/assistantPreparationContext':context,'@/lib/business/assistantTopics':topics,'@/lib/business/assistantProjectFacts':projectFacts,
   '@/lib/business/assistantQualitySource':quality,'@/lib/p6-ui/formatters':formatters,
   '@/lib/business/documentVersionPulseNavigation':{documentVersionPulseCopy:()=>({})},
   '@/lib/business/documentReferences':{normalizeDocumentIdentifier:()=>null},
   '@/lib/business/assistantDocumentSearch':{assistantDocumentPage:()=>({})},
   '@/lib/business/assistantCommerceSource':{pulseCommerceRead:()=>false},
   '@/lib/business/assistantAuditSource':{pulseAuditRead:()=>false},
  };
  const exported={} as {P6AssistantPreparation:React.ComponentType<{orgId:string}>};
  new Function('require','exports',compiled.outputText)((key:string)=>dependencies[key]??(key.startsWith('@/')?{}:fallback(key)),exported);
  return {enabled,html:renderToStaticMarkup(React.createElement(exported.P6AssistantPreparation,{orgId:org}))};
 }
 const opened=render();
 assert.equal(opened.enabled.get('assistant-quality-risk-source'),true);
 assert.match(opened.html,/Project risks and related actions|Risk actions in the excerpt/);
 assert.match(opened.html,/RIS-3 · Supplier delay/);
 assert.match(opened.html,/ACT-4 · Confirm delivery record/);
 assert.ok(opened.html.includes(`riskRecord=${riskId}&amp;riskAction=${actionId}`));
 assert.doesNotMatch(opened.html,/Private person|Not projected/);
 assert.match(render({language:'FR'}).html,/Actions rattachées aux risques dans l’extrait/);
 const actionsOnly=render({mode:'actions',language:'EN'});
 assert.match(actionsOnly.html,/Open actions in the excerpt/);
 assert.match(actionsOnly.html,/Due date · 2026\/12\/12/);
 assert.ok(actionsOnly.html.includes(`qualite/actions?projectId=${project}&amp;recordId=${actionId}`));
 assert.doesNotMatch(actionsOnly.html,/Supplier delay/);
 assert.match(render({qualityDenied:true}).html,/You do not have access to this project’s Quality sources/);
 for(const options of [{projectPending:true},{modules:['documents','quality']},{modules:['documents','projects']},{tenantSlug:'nexa'}]){
  const blocked=render(options);
  assert.equal(blocked.enabled.get('assistant-quality-risk-source'),false);
  assert.doesNotMatch(blocked.html,/RIS-3|ACT-4|riskRecord=/);
 }
});
