import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pulseChatIsFollowUp,pulseChatProjectReference,pulseChatReplaySelection,pulseChatSources} from '../../src/lib/business/pulseChatContext.ts';
import {pulseOperationalTopic} from '../../src/lib/business/pulseOperationalTopic.ts';
import {pulseReplyAnalysisAnchor} from '../../src/lib/business/pulsePromptHistory.ts';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {legacyAutomationDestination} from '../../src/lib/business/assistantPreparationContext.ts';
import {navigationEntryForPath,visibleBusinessNavigation} from '../../src/lib/business/navigation.ts';

test('P6ONE AI remains the product while the conversational assistant is P6ONE Pulse',()=>{
 const assistant=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(assistant,/title="P6ONE Pulse"/);
 assert.match(assistant,/Assistant conversationnel de P6ONE AI/);
 assert.doesNotMatch(assistant,/P6ONE AI Assistant/);
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(project,/P6PulseIcon[\s\S]+?Préparer le résumé avec P6ONE Pulse/);
 const resource=readFileSync('src/components/hr/Resource360.tsx','utf8');
 assert.match(resource,/P6PulseIcon[\s\S]+?Préparer la lecture des absences avec P6ONE Pulse/);
});

test('P6ONE AI navigation requires both its entitlement and access to canonical document sources',()=>{
 assert.equal(visibleBusinessNavigation(['ai']).some(entry=>entry.key==='ai'),false);
 assert.equal(visibleBusinessNavigation(['documents']).some(entry=>entry.key==='ai'),false);
 assert.equal(visibleBusinessNavigation(['ai','documents']).find(entry=>entry.key==='ai')?.href,'/p6one-ai');
 assert.equal(navigationEntryForPath('/p6one-ai')?.key,'ai');
});
test('the Pulse pictogram remains a vector conversation mark',()=>{
 const icon=readFileSync('src/components/branding/P6PulseIcon.tsx','utf8');
 assert.match(icon,/createLucideIcon\('P6Pulse'/);
 assert.match(icon,/key:'bubble'/);
 assert.match(icon,/key:'messages'/);
 assert.match(icon,/key:'spark'/);
 assert.doesNotMatch(icon,/<img|\.png|\.jpe?g/i);
});

test('legacy automation links keep the tenant, Pulse source context and ambiguous inputs',()=>{
 const origin='https://preview.example';
 const query={assistant_domain:'ged',assistant_document:['a','b'],ged_view:'analyses'};
 const linked=new URL(legacyAutomationDestination('Nexa Conseil',query,true),origin);
 assert.equal(linked.pathname,'/Nexa%20Conseil/p6one-ai');
 assert.equal(linked.searchParams.get('ai_area'),'pulse');
 assert.deepEqual(linked.searchParams.getAll('assistant_document'),['a','b']);
 const catalogue=new URL(legacyAutomationDestination('nexa',{ged_view:'analyses'},true),origin);
 assert.equal(catalogue.searchParams.get('ai_area'),'agents');
 assert.equal(catalogue.searchParams.get('ged_view'),'analyses');
 const legacy=new URL(legacyAutomationDestination('Nexa Conseil',query,false),origin);
 assert.equal(legacy.pathname,'/Nexa%20Conseil/documents/automatisations');
 assert.deepEqual(legacy.searchParams.getAll('assistant_document'),['a','b']);
});

test('floating Pulse requires the route tenant, both Pulse grants and the current module grant',()=>{
 const source=readFileSync('src/components/platform/P6FloatingAssistant.tsx','utf8');
 const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const require=createRequire(import.meta.url);
 function rendered(modules:string[],slug='orion',section='finance',switching=false){
  const exports:Record<string,unknown>={};
  const stubs={
   'next/dynamic':()=>()=>null,
   'next/link':()=>null,
   'next/navigation':{useSearchParams:()=>new URLSearchParams()},
   '@/components/branding/P6PulseIcon':{P6PulseIcon:()=>null},
   '@/components/golden/GoldenPage':{goldenSecondaryButtonClassName:''},
   '@/components/p6/P6Primitives':{P6Button:'button',P6Drawer:'aside',P6Loading:'span'},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:'tenant',slug},allowedModules:modules,switching})},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
   '@/lib/business/assistantProjectFacts':{assistantProjectId:()=>null},
   '@/lib/business/assistantTopics':{assistantDomains:[]},
   '@/lib/business/navigation':{navigationEntryForPath,visibleBusinessNavigation},
   '@/lib/p6-ui/shellCopy':{getShellCopy:()=>({}),getShellModuleLabel:(_copy:unknown,_key:string,label:string)=>label},
  };
  new Function('require','exports',code)((name:string)=>Object.hasOwn(stubs,name)?stubs[name as keyof typeof stubs]:require(name),exports);
  const Assistant=exports.P6FloatingAssistant as (props:{orgId:string;pathname:string})=>React.ReactNode;
  return renderToStaticMarkup(createElement(Assistant,{orgId:'orion',pathname:'/orion/'+section}));
 }
 const granted=['ai','documents','finance'];
 assert.match(rendered(granted),/aria-label="Open P6ONE AI"/);
 assert.equal(rendered(['finance','documents']),'');
 assert.equal(rendered(['ai','finance']),'');
 assert.equal(rendered(['ai','documents']),'');
 assert.equal(rendered(granted,'nexa'),'');
 assert.equal(rendered(granted,'orion','finance',true),'');
 assert.equal(rendered(granted,'orion','p6one-ai'),'');
});


test('Pulse chat resolves typed subjects through authorized tenant routes and carries the topic into a follow-up',()=>{
 const finance=pulseChatSources('Où vérifier la marge et les risques ?', 'nexa', ['finance','quality','documents']);
 assert.deepEqual(finance?.topic,{domain:'finance',intent:'finance-margin'});
 assert.ok(finance?.links.some(link=>link.href==='/nexa/finance/marges'));
 assert.ok(finance?.links.some(link=>link.href==='/nexa/qualite/risques'));
 assert.equal(finance?.links.some(link=>link.href.includes('/projects')),false);
 const followup=pulseChatSources('Et pour ce mois-ci ?', 'nexa', ['finance'], finance?.topic);
 assert.deepEqual(followup?.links,[{label:'Valorisation et marges',href:'/nexa/finance/marges'}]);
 assert.equal(pulseChatSources('What about margin?', 'nexa', ['documents'], finance?.topic),null);
 assert.equal(pulseChatProjectReference('Please open prj-2026-003.'),'PRJ-2026-003');
 assert.equal(pulseChatProjectReference('Open a project'),null);
 const continuation=pulseChatSources('Et aussi pour décembre ?', 'nexa', ['finance','quality'], finance?.topics);
 assert.deepEqual(continuation?.topics.map(topic=>topic.domain),['finance','quality']);
 const scoped=pulseChatSources('Où rapprocher les PCA et FAE ?', 'nexa', ['finance'], undefined, {
  project:'00000000-0000-4000-8000-000000000011',client:'00000000-0000-4000-8000-000000000012',
 });
 assert.ok(scoped?.links.some(link=>link.href==='/nexa/finance/facturation?finance_project=00000000-0000-4000-8000-000000000011&finance_client=00000000-0000-4000-8000-000000000012'));
 const reduced=pulseChatSources('And for December?', 'nexa', ['quality'], finance?.topics);
 assert.deepEqual(reduced?.topics.map(topic=>topic.domain),['quality']);
});

test('Pulse only forwards a message when the user selects BYOK and the project read succeeds',async()=>{
 const source=readFileSync('src/components/platform/P6PulseChat.tsx','utf8');
 const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const require=createRequire(import.meta.url);
 const jsxRuntime=require('react/jsx-runtime');
 const org='orion';
 const projectId='397ffe42-c6e7-4136-8f2e-036aebb44fbc';
 const projectCode='PRJ-2026-003';
 const question='What risks affect PRJ-2026-003?';

 async function send(provider:string|null,readStatus=200,reportedCode=projectCode,draft=question,
   priorTurns:Record<string,unknown>[]=[],replayThread=false) {
  const calls:{url:string;init:RequestInit}[]=[];
  const turns:Record<string,unknown>[]=[];
  const restored:{turn:unknown;outcome:unknown}[]=[];
  let submit:((event:{preventDefault:()=>void})=>void)|undefined;
  let refresh:(()=>void)|undefined;
  let stateIndex=0;
  const elements={
   ...jsxRuntime,
   jsx:(type:unknown,props:{children?:unknown;onClick?:()=>void},key:unknown)=>{
    if(type==='button'&&props.children==='Refresh this conversation’s answers') refresh=props.onClick;
    return jsxRuntime.jsx(type,props,key);
   },
   jsxs:(type:unknown,props:{onSubmit?:typeof submit},key:unknown)=>{
    if(type==='form'&&props.onSubmit)submit=props.onSubmit;
    return jsxRuntime.jsxs(type,props,key);
   },
  };
  const stubs:Record<string,unknown>={
   react:{useEffect:()=>{},useId:()=>'chat',useRef:(value:unknown)=>({current:value}),
    useState:(initial:unknown)=>{
     const index=stateIndex++;
     return [index===0?draft:index===1?provider:initial,()=>{}];
    }},
   'react/jsx-runtime':elements,
   'next/link':()=>null,
   '@/components/golden/GoldenPage':{goldenSecondaryButtonClassName:'',goldenPanelClassName:''},
   '@/components/p6/P6Primitives':{P6Button:'button'},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:'tenant',slug:org},allowedModules:['ai','documents','projects','quality','finance']})},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
   '@/lib/business/assistantProjectFacts':{assistantProjectId:(value:string)=>value===projectId?value:null,assistantProjectReference:(value:string)=>value.trim()||null},
   '@/lib/business/pulseOperationalTopic':{pulseOperationalTopic},
   '@/lib/business/pulsePromptHistory':{pulseReplyAnalysisAnchor},
   '@/lib/business/pulseChatContext':{pulseChatIsFollowUp,pulseChatProjectReference,pulseChatReplaySelection,pulseChatSources},
   '@/lib/business/assistantTopics':{assistantDomains:[],assistantSourceLabelsEn:{}},
   '@/lib/p6-ui/formatters':{formatP6Number:(value:number)=>String(value)},
   '@/components/branding/P6PulseIcon':{P6PulseIcon:()=>null},
   './P6PulseHistoryControl':{P6PulseHistoryControl:()=>null},
   './P6PulseConversationSession':{usePulseConversation:()=>({scope:org,turns:priorTurns,
    add:(turn:Record<string,unknown>)=>turns.push(turn),reset:()=>{},
    restoreAnswer:(turn:unknown,outcome:unknown)=>restored.push({turn,outcome})})},
  };
  const fakeFetch=async(url:string,init:RequestInit)=>{
   calls.push({url,init});
   if(url.endsWith('/ai/analyze')&&JSON.parse(String(init.body)).question==='Restricted older question') {
    return Response.json({status:'answered',answer:'must not appear',links:[{label:'Secret',href:'/orion/finance/marges'}]},{status:403});
   }
   if(url.endsWith('/ai/analyze'))return Response.json({status:'answered',answer:'Recognised revenue: 1,800 euros.',links:[
    {label:'Finance',href:'/orion/finance/marges'},
    {label:'Different tenant',href:'/nexa/finance/marges'},
   ]});
   return init.method==='POST'
    ? Response.json({source:{projectId,code:reportedCode},result:{analysis:'Review the two open risks.',citations:['risks'],recommendations:[],proposedActions:[]},provider,model:'sku'})
    : Response.json({facts:{projectId,code:projectCode,name:'ORION'}},{status:readStatus});
  };
  const exports:Record<string,unknown>={};
  new Function('require','exports','fetch',code)((name:string)=>Object.hasOwn(stubs,name)?stubs[name]:require(name),exports,fakeFetch);
  const Chat=exports.P6PulseChat as (props:{orgId:string})=>React.ReactNode;
  Chat({orgId:org});
  if(replayThread){
   assert.ok(refresh);
   refresh();
  } else {
   assert.ok(submit);
   submit({preventDefault(){}});
  }
  await new Promise<void>(resolve=>setImmediate(resolve));
  return {calls,turns,restored};
 }

 const internal=await send(null);
 assert.equal(internal.calls.length,1);
 assert.equal(internal.calls[0].url,'/api/organizations/orion/ai/analyze');
 assert.equal(internal.calls[0].init.method,'POST');
 assert.deepEqual(JSON.parse(String(internal.calls[0].init.body)),{question,language:'EN',context:{project:projectCode,scope:'project'}});
 assert.equal(internal.turns[0].analysisQuestion,question);
 assert.equal(internal.turns[0].reply,undefined);
 const finance=await send(null,200,projectCode,'What is our total margin?');
 assert.equal(finance.calls.length,1);
 assert.equal(finance.calls[0].url,'/api/organizations/orion/ai/analyze');
 assert.deepEqual(JSON.parse(String(finance.calls[0].init.body)),{question:'What is our total margin?',language:'EN',context:{}});
 assert.equal(finance.turns[0].internalAnswer,'Recognised revenue: 1,800 euros.');
 assert.deepEqual(finance.turns[0].links,[{label:'Finance',href:'/orion/finance/marges'}]);
 const november=await send(null,200,projectCode,'And in November?',finance.turns);
 const december=await send(null,200,projectCode,'And in December?',november.turns);
 for(const followUp of [november,december]) {
   assert.equal(followUp.calls.length,1);
   assert.equal(followUp.calls[0].url,'/api/organizations/orion/ai/analyze');
   assert.equal(JSON.parse(String(followUp.calls[0].init.body)).previousQuestion,'What is our total margin?');
   assert.equal(followUp.turns[0].analysisQuestion,'What is our total margin?');
 }
 const newTopic=await send(null,200,projectCode,'Tell me about PRJ-2026-003.',december.turns);
 assert.match(newTopic.calls[0].url,/assistant-project/);
 const external=await send('anthropic');
 assert.equal(external.calls.length,2);
 assert.deepEqual(JSON.parse(String(external.calls[1].init.body)),{
  projectId,expectedCode:projectCode,question,language:'EN',provider:'anthropic',consent:true,
 });
 assert.deepEqual(external.turns[0].reply,{
  text:'Review the two open risks.',citations:['risks'],recommendations:[],proposedActions:[],provider:'anthropic',model:'sku',
 });
 const denied=await send('anthropic',403);
 assert.equal(denied.calls.length,1);
 assert.equal(denied.turns[0].projectRead,'denied');
 const oldQuestion={restored:true,question:'Restricted older question',links:[],replay:{language:'FR',context:{project:projectCode}}};
 const currentQuestion={restored:true,question,links:[],replay:{language:'EN',context:{period:'2026-11'}}};
 const noReplay={restored:true,question:'Previous provider request',links:[]};
 const history=await send('anthropic',200,projectCode,'',[oldQuestion,noReplay,currentQuestion],true);
 assert.equal(history.calls.length,2);
 assert.ok(history.calls.every(call=>call.url==='/api/organizations/orion/ai/analyze'&&call.init.cache==='no-store'));
 assert.deepEqual(history.calls.map(call=>JSON.parse(String(call.init.body))),[
  {question:oldQuestion.question,...oldQuestion.replay},
  {question:currentQuestion.question,...currentQuestion.replay},
 ]);
 assert.deepEqual(history.restored,[
  {turn:oldQuestion,outcome:{status:'denied',links:[]}},
  {turn:currentQuestion,outcome:{status:'refreshed',answer:'Recognised revenue: 1,800 euros.',links:[{label:'Finance',href:'/orion/finance/marges'}]}},
 ]);
 assert.deepEqual(history.turns,[]);
 const mismatch=await send('anthropic',200,'PRJ-2026-999');
 assert.equal(mismatch.turns[0].reply,undefined);
 assert.equal(mismatch.turns[0].providerFailure,'unavailable');
});
