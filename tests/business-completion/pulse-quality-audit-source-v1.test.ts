import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import * as auditSources from '../../src/lib/business/assistantAuditSource.ts';
import * as topics from '../../src/lib/business/assistantTopics.ts';
import * as context from '../../src/lib/business/assistantPreparationContext.ts';
import * as projectFacts from '../../src/lib/business/assistantProjectFacts.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const {pulseAuditPage,pulseAuditRead,pulseAuditReadFailure,pulseAuditSource}=auditSources;
const {ambiguousPulseParameters,pulseWorkspaceDefaults}=context;

const organizationId='11111111-1111-4111-8111-111111111111';
const projectId='22222222-2222-4222-8222-222222222222';
const id=(index:number)=>'33333333-3333-4333-8333-'+String(index).padStart(12,'0');
const project={id:projectId,code:'AST-PROJ',name:'Atlas',canWrite:true};
const audit=(index:number)=>({id:id(index),projectId,number:'AUD-'+index,title:'Revue',date:'2026-11-14',result_snapshot:'not projected'});
const organization='asteria-industries';
const source=(audits:unknown[],projects:unknown[]=[project],tenant=organizationId)=>
 pulseAuditSource({organizationId:tenant,projects,audits},organizationId,organization);

test('Audit reading is opt-in for the correct tenant, intent and module',()=>{
 const modules=['documents','quality'];
 const intent=topics.assistantSelection('quality','quality-audit',organization,modules).intent;
 assert.equal(pulseAuditRead(true,modules,intent?.read,'open'),true);
 assert.equal(pulseAuditRead(false,modules,intent?.read,'open'),false);
 assert.equal(pulseAuditRead(true,['documents'],intent?.read,'open'),false);
 assert.equal(pulseAuditRead(true,modules,'review','open'),false);
 assert.equal(pulseAuditRead(true,modules,intent?.read,''),false);
 assert.equal(pulseWorkspaceDefaults.assistant_audit_read,'');
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams('assistant_audit_read=open&assistant_audit_read=closed')),['assistant_audit_read']);
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams('assistant_audit_search=x&assistant_audit_search=y&assistant_audit_page=1&assistant_audit_page=2')),
  ['assistant_audit_search','assistant_audit_page']);
});

test('the audit preview uses exact authorized projects and does not expose snapshots or write capability',()=>{
 const response=source(Array.from({length:8},(_,index)=>audit(index+1)));
 assert.ok(response);
 assert.equal(response.count,8);
 assert.equal(response.entries.length,8);
 assert.equal(pulseAuditPage(response,'','').entries.length,6);
 assert.deepEqual(response.entries[0],{
  id:id(1),number:'AUD-1',title:'Revue',projectCode:'AST-PROJ',projectName:'Atlas',date:'2026-11-14',
  href:`/asteria-industries/qualite/audit?auditId=${id(1)}&projectId=${projectId}`,
 });
 assert.deepEqual(source([]),{count:0,entries:[]});
 assert.equal(source([{...audit(1),date:'2026-02-30'}])?.entries[0].date,null);
});

test('all authorized audits remain searchable and reachable after the first page without inventing matches',()=>{
 const review=source([...Array.from({length:6},(_,index)=>audit(index+1)),{...audit(7),title:'Évaluation stratégique'},audit(8)]);
 assert.ok(review);
 assert.deepEqual(pulseAuditPage(review,'','2').entries.map(entry=>entry.id),[id(7),id(8)]);
 assert.equal(pulseAuditPage(review,'','99999').page,1);
 assert.equal(pulseAuditPage(review,'','wrong').page,0);
 assert.equal(pulseAuditPage(review,'evaluation strategique','2').entries[0]?.id,id(7));
 assert.equal(pulseAuditPage(review,'ast-proj','1').count,8);
 assert.equal(pulseAuditPage(review,'AUD-8','').entries[0]?.id,id(8));
 assert.equal(pulseAuditPage(review,'does not exist','').count,0);
 assert.equal(pulseAuditPage(review,'\n','').invalidSearch,true);
});

test('foreign, duplicated and unscoped records fail closed before any link is constructed',()=>{
 assert.equal(source([audit(1)],[project],'nexa'),null);
 assert.equal(source([audit(1)],[]),null);
 assert.equal(source([audit(1),audit(1)]),null);
 assert.equal(source([audit(1)],[project,project]),null);
 assert.equal(source([{...audit(1),id:'../../private'}]),null);
 assert.equal(pulseAuditReadFailure(401),'AUDIT_AUTH');
 assert.equal(pulseAuditReadFailure(403),'AUDIT_FORBIDDEN');
 assert.equal(pulseAuditReadFailure(503),'AUDIT_UNAVAILABLE');
});

test('the mounted intent uses the same no-store authorized Audit GET, with localized no-data and refusal states',()=>{
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 const route=readFileSync('src/app/api/organizations/[orgId]/quality/audits/route.ts','utf8');
 assert.match(page,/queryKey:\['assistant-audit-source',tenant\?\.id\],enabled:auditOpen/);
 assert.match(page,/quality\/audits\?view=registry',\{\s*cache:'no-store',credentials:'same-origin',signal/);
 assert.match(page,/pulseAuditSource\(await response\.json\(\),tenant\?\.id\?\?'',orgId\)/);
 assert.match(page,/audit\.isSuccess&&!audit\.isFetching&&!audit\.isPlaceholderData/);
 assert.match(page,/formatP6Date\(entry\.date,\{locale\}\)/);
 assert.match(route,/auditRegistryReadAuthority\(db,tenant\.id\)/);
 const authority=readFileSync('src/lib/server/auditRegistryReadAuthority.ts','utf8');
 assert.match(authority,/p_module_key: 'quality', p_permission_key: 'READ'/);
 assert.match(authority,/p_feature: 'quality\.capa', p_permission: 'READ'/);
 assert.match(route,/p6_project_record_detail/);
 for(const label of ['Lire les audits autorisés','Read authorized audits','Aucun audit accessible','No accessible audit','Le registre des audits est indisponible','The audit register is unavailable']){
  assert.ok(page.includes(label),label);
 }
});

test('the mounted Pulse Audit register opens a source beyond the first page and keeps the exact URL filter on refresh',()=>{
 const sourceState=source([...Array.from({length:6},(_,index)=>audit(index+1)),{...audit(7),title:'Évaluation stratégique'},audit(8)]);
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 const javascript=ts.transpileModule(page,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(javascript.diagnostics?.length,0);
 const fallback=createRequire(import.meta.url);
 const layout=({children,title,action}:React.PropsWithChildren<{title?:string;action?:React.ReactNode}>)=>React.createElement('section',null,title,children,action);
 const link=({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children);
 function mount(parameters:string,locale:'FR'|'EN'='EN',flags:{denied?:boolean;refetching?:boolean;foreign?:boolean}={}){
  const params=new URLSearchParams('assistant_domain=quality&assistant_intent=quality-audit&assistant_audit_read=open'+parameters);
  const patch:Record<string,string>[]=[];
  let enabled=false;
  let nextPage:(page:number)=>void=()=>assert.fail('No pagination was rendered');
  const dependencies:Record<string,unknown>={
   'next/link':{default:link},'next/navigation':{useSearchParams:()=>params},
   '@tanstack/react-query':{useQuery:({queryKey:[key],enabled:active}:{queryKey:string[];enabled:boolean})=>{
    if(key!=='assistant-audit-source')return {};
    enabled=Boolean(active);
    return flags.denied?{isError:true,error:Error('AUDIT_FORBIDDEN'),data:sourceState}:{isSuccess:true,isFetching:flags.refetching,data:sourceState};
   },useMutation:()=>assert.fail('Audit source discovery cannot call inference')},
   '@/components/p6/P6Primitives':{P6Button:'button',P6CoverageNotice:layout,P6PropertyGrid:()=>null},
   '@/components/hr/HrReferenceUi':{HrSectionCard:layout},
   '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>locale},
   '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:(defaults:Record<string,string>)=>[readWorkspaceQuery(params,defaults),(change:Record<string,string>)=>patch.push(change)]},
   '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:organizationId,slug:flags.foreign?'foreign':organization},allowedModules:['documents','quality']})},
   '@/components/p6/P6TableToolbar':{P6Pagination:({onPage}: {onPage:(page:number)=>void})=>{nextPage=onPage;return null;}},
   '@/lib/business/assistantPreparationContext':context,'@/lib/business/assistantTopics':topics,'@/lib/business/assistantProjectFacts':projectFacts,
   '@/lib/business/assistantAuditSource':auditSources,'@/lib/p6-ui/formatters':formatters,
   '@/lib/business/documentVersionPulseNavigation':{documentVersionPulseCopy:()=>({})},
   '@/lib/business/documentReferences':{normalizeDocumentIdentifier:()=>null},
   '@/lib/business/assistantDocumentSearch':{assistantDocumentPage:()=>({})},
   '@/lib/business/assistantCommerceSource':{pulseCommerceRead:()=>false},
  };
  const exported={} as {P6AssistantPreparation:React.ComponentType<{orgId:string}>};
  new Function('require','exports',javascript.outputText)((key:string)=>dependencies[key]??(key.startsWith('@/')?{}:fallback(key)),exported);
  const html=renderToStaticMarkup(React.createElement(exported.P6AssistantPreparation,{orgId:organization}));
  return {html,enabled,patch,nextPage};
 }
 const first=mount('');
 assert.equal(first.enabled,true);
 assert.doesNotMatch(first.html,/AUD-7/);
 first.nextPage(1);
 assert.deepEqual(first.patch,[{assistant_audit_page:'2'}]);
 const second=mount('&assistant_audit_page=2');
 assert.match(second.html,/AUD-7/);
 assert.match(second.html,new RegExp(`qualite/audit\\?auditId=${id(7)}&amp;projectId=${projectId}`));
 const filtered=mount('&assistant_audit_search=evaluation','FR');
 assert.match(filtered.html,/Évaluation stratégique/);
 assert.match(filtered.html,/Rechercher dans le registre des audits/);
 assert.doesNotMatch(filtered.html,/AUD-1/);
 assert.match(mount('&assistant_audit_search=does-not-exist').html,/No accessible audit matches this search/);
 for(const flags of [{denied:true},{refetching:true},{foreign:true}])assert.doesNotMatch(mount('&assistant_audit_page=2','EN',flags).html,/AUD-7/);
 assert.equal(mount('&assistant_audit_page=2','EN',{foreign:true}).enabled,false);
});
