import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRequire} from 'node:module';
import * as avv from '../../src/lib/business/avv.ts';
import * as taxonomies from '../../src/lib/business/taxonomies.ts';
import * as avvCommercialDocuments from '../../src/lib/business/avvCommercialDocuments.ts';
import {avvStaffingForecast} from '../../src/lib/business/avvStaffingForecast.ts';
import * as avvDatedStaffingNeed from '../../src/lib/business/avvDatedStaffingNeed.ts';
import * as copy from '../../src/lib/business/avvDossierCopy.ts';
import {businessCommandModules} from '../../src/lib/business/command.ts';
import * as continuity from '../../src/lib/business/commerceContinuity.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {commerceProbability} from '../../src/lib/business/commerceMetrics.ts';
import {moneyCurrency} from '../../src/lib/business/money.ts';
import {resourcePagedCollection} from '../../src/lib/hr/resourcePagedCollection.ts';
const {validateAvvPayload,avvOperations}=avv;
const id='7464f718-ace7-4090-93f0-8a5abd97699f';
test('requirements require a verifiable source and acceptance criterion',()=>{
 assert.throws(()=>validateAvvPayload('SAVE_AVV_REQUIREMENT',{title:'Exigence',sourceReference:'',acceptanceCriteria:'Contrôle'}));
 assert.doesNotThrow(()=>validateAvvPayload('SAVE_AVV_REQUIREMENT',{title:'Exigence',sourceReference:'CDC QA V1',acceptanceCriteria:'100 cycles sans défaut'}));
});
test('risk and skill levels are bounded; load is positive, not a people count',()=>{
 assert.throws(()=>validateAvvPayload('SAVE_AVV_RISK',{title:'Risque',probability:5,impact:2,mitigationPlan:'Préparer'}));
 assert.throws(()=>validateAvvPayload('SAVE_AVV_SKILL_NEED',{skillId:id,requiredLevel:2.5,minimumPeople:1,plannedHours:40}));
 assert.throws(()=>validateAvvPayload('SAVE_AVV_SKILL_NEED',{skillId:id,requiredLevel:2,minimumPeople:1,plannedHours:0}));
 assert.doesNotThrow(()=>validateAvvPayload('SAVE_AVV_SKILL_NEED',{skillId:id,requiredLevel:3,minimumPeople:1,plannedHours:400}));
});
test('update captures revision; tenant, project and catalog labels cannot be injected',()=>{
 assert.throws(()=>validateAvvPayload('SAVE_AVV_REQUIREMENT',{id,title:'Exigence',acceptanceCriteria:'Contrôle',sourceReference:'QA'}));
 for(const key of ['organization_id','project_id','created_by','skill_name'])assert.throws(()=>validateAvvPayload('SAVE_AVV_SKILL_NEED',{skillId:id,requiredLevel:3,minimumPeople:1,plannedHours:40,[key]:id}));
});
test('AVV operations are Commerce-scoped and cannot fall back to Project entitlement',()=>{
 for(const operation of avvOperations)assert.deepEqual(businessCommandModules(operation,{}),['commerce']);
});
test('forward delta reuses canonical masters and preserves conversion guards',()=>{
 const sql=readFileSync(new URL('../../supabase/migrations/20261012141807_p6one_avv_canonical_continuity.sql',import.meta.url),'utf8');
 assert.doesNotMatch(sql,/CREATE TABLE.*(?:avv_risks|avv_skills|avv_actions)/i);
 assert.match(sql,/ALTER TABLE public.project_risks ADD COLUMN source_opportunity_id/);
 assert.match(sql,/AS RESTRICTIVE FOR ALL TO anon,authenticated/);
 assert.match(sql,/p6one_delivery.command\(p_tenant,p_operation,p_request,p_target,p_payload,p_reason\)/);
 assert.match(sql,/UPDATE public.project_skill_requirements SET project_id=p_project/);
 assert.match(sql,/target_guard\(p_tenant,'opportunity',p_target,'WRITE'\)/);
 assert.match(sql,/AVV_STALE_REVISION/);
});

const projectId='7414c12d-a00e-4450-821f-7f09455b868e';
const tenantId='e17339b4-9f65-4328-98b0-737ebbc99759';
const partyId='1a2ca096-0543-4e6f-98eb-5254e5d95646';
const routeSource=readFileSync(new URL('../../src/app/api/organizations/[orgId]/business/route.ts',import.meta.url),'utf8');
const routeModule=ts.transpileModule(routeSource,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;

async function runAvvRead({entitled=true,readAllowed=true,ambiguous=false,dossierAllowed=true,partyVisible=true,partyAllowed=true,readParty=false,readOpportunity=false,opportunityVisible=true,partyReference=partyId,includeDocuments=false,projectAbsent=false,staffingNeedId='',aal='aal2',resourcesAllowed=true,orderPresent=false,omitProvenance=false,needs=[] as unknown[],metrics={estimated_revenue:'45000.25',currency:'USD',probability_percent:0,target_date:'2026-11-30'} as Record<string,unknown>}={}){
 const calls:unknown[][]=[];
 const dossier={opportunity:{id},requirements:[],risks:[],needs,
  ...(staffingNeedId&&!omitProvenance?{staffingProvenance:{hasNonCancelledOrder:orderPresent,hasTransferredProject:!projectAbsent}}:{}),
 };
 const opportunityRows=Array.from({length:501},(_,index)=>({id:`opportunity-${index}`,code:`OPP-${String(index).padStart(3,'0')}`,title:`Opportunity ${index}`}));
 function from(table:string){
  calls.push(['from',table]);
  let data=opportunityRows;
  const query={
   select(value:string){calls.push(['select',value]);return query;},
   eq(field:string,value:string){calls.push(['eq',field,value]);return query;},
   neq(field:string,value:string){calls.push(['neq',field,value]);return query;},
   is(field:string,value:null){calls.push(['is',field,value]);return query;},
   order(field:string){calls.push(['order',field]);return query;},
   in(field:string,values:string[]){calls.push(['in',field,values]);return query;},
   range(start:number,end:number){calls.push(['range',start,end]);data=table==='commercial_documents'?[]:opportunityRows.slice(start,end+1);return query;},
   abortSignal(){return query;},
   async maybeSingle(){
    if(table==='commercial_opportunities')return {data:opportunityVisible?{id,code:'AST-OPP-041',title:'Linked opportunity',description:'Scope',third_party_id:partyId,...metrics,projection_internal:'must not ship'}:null,error:null};
    if(table==='external_organizations')return {data:partyVisible?{id:partyId}:null,error:null};
    return ambiguous?{data:null,error:{message:'More than one project'}}:{data:projectAbsent?null:{id:projectId},error:null};
   },
   then(resolve:(value:{data:typeof opportunityRows;count:number;error:null})=>unknown){return Promise.resolve({data,count:table==='commercial_documents'?0:opportunityRows.length,error:null}).then(resolve);},
  };
  return query;
 }
 const modules:Record<string,unknown>={
  'next/server':{NextResponse:Response},
  '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenantId,slug:'asteria'}],allowedModules:entitled?['commerce','projects','resources']:['commerce']})},
  '@/lib/supabase/server':{createClient:async()=>({
   auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal},error:null})}},
   rpc:(...args:unknown[])=>{
    calls.push(args);
    const allowed=(args[1] as {p_module_key?:string})?.p_module_key==='resources'?resourcesAllowed:partyAllowed;
    if(args[0]==='p6one_authorize')return {abortSignal:()=>Promise.resolve({data:allowed,error:null})};
    const detail=Promise.resolve(dossierAllowed?{data:dossier,error:null}:{data:null,error:{message:'GRANT_DENIED'}});
    return Object.assign(detail,{abortSignal:()=>detail});
   },
   from,
  })},
  '@/lib/business/command':{businessErrors:{GRANT_DENIED:'Denied',TENANT_DENIED:'Denied',VALIDATION_ERROR:'Invalid'}},
  '@/lib/business/commerceContinuity':continuity,
  '@/lib/business/commerceMetrics':{commerceProbability},
  '@/lib/business/avvCommercialDocuments':avvCommercialDocuments,
  '@/lib/business/avvStaffingForecast':{avvStaffingForecast},
  '@/lib/business/avvDatedStaffingNeed':avvDatedStaffingNeed,
  '@/lib/business/money':{moneyCurrency},
  '@/lib/p6-ui/formatters':formatters,
  '@/lib/hr/resourcePagedCollection':{resourcePagedCollection},
  '@/lib/server/authorization/pilotRoutes':{PILOT_ROUTE_POLICIES:{projectDetail:{module:'projects',action:'view'}}},
  '@/lib/server/authorization/requireOrganizationAccess':{requireOrganizationAccess:async(input:unknown)=>{calls.push(['authorize',input]);if(!readAllowed)throw Error('GRANT_DENIED');}},
 };
 const exports={} as {GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>};
 new Function('require','exports',routeModule)((module:string)=>modules[module]??{},exports);
 const selection=readOpportunity?`opportunityDetail=${id}`:readParty?`partyOpportunities=${encodeURIComponent(partyReference)}`:`avvOpportunity=${id}${includeDocuments?'&avvDocuments=1':''}${staffingNeedId?'&avvStaffingNeed='+staffingNeedId:''}`;
 const response=await exports.GET(new Request(`http://localhost/api/organizations/asteria/business?module=commerce&${selection}`),{params:Promise.resolve({orgId:'asteria'})});
 return {response,body:await response.json(),calls};
}

test('AVV returns the authorized project from canonical provenance even without attached AVV items',async()=>{
 const {response,body,calls}=await runAvvRead();
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal(body.linkedProjectId,projectId);
 assert.equal(body.linkedPartyId,partyId);
 assert.deepEqual(body.requirements,[]);
 assert.deepEqual(calls,[
  ['p6_avv_detail',{p_tenant:tenantId,p_opportunity:id}],
  ['from','project_projects'],['select','id'],['eq','organization_id',tenantId],
  ['eq','opportunity_id',id],['eq','source_type','opportunity'],['is','archived_at',null],
  ['authorize',{orgId:tenantId,module:'projects',action:'view',resource:{type:'project',id:projectId},allowPlatformSuperadmin:false,requireMembership:true}],
  ['from','commercial_opportunities'],['select','third_party_id'],['eq','organization_id',tenantId],['eq','id',id],
  ['from','external_organizations'],['select','id'],['eq','organization_id',tenantId],['eq','id',partyId],['neq','status','ARCHIVED'],
 ]);
});

test('AVV carries weighted effort only within the authorized opportunity dossier',async()=>{
 const input={
  includeDocuments:true,projectAbsent:true,
  needs:[{id:projectId,project_id:null,planned_hours:24}],
  metrics:{status:'OPEN',stage:'QUALIFICATION',commercial_outcome:null,probability_percent:50},
 };
 const {response,body,calls}=await runAvvRead(input);
 assert.equal(response.status,200);
 assert.deepEqual(body.staffingForecast,{status:'ready',probability:50,rows:[{id:projectId,weightedHours:12}]});
 assert.equal(calls.filter(call=>call[0]==='from'&&call[1]==='commercial_opportunities').length,1);
 const denied=await runAvvRead({...input,dossierAllowed:false});
 assert.equal(denied.response.status,403);
 assert.equal(denied.body.staffingForecast,undefined);
 assert.ok(!denied.calls.some(call=>call[0]==='from'));
 const unavailable=await runAvvRead({...input,opportunityVisible:false});
 assert.deepEqual(unavailable.body.staffingForecast,{status:'missingSource'});
});

test('Staffing reads one dated AVV need under both rights and returns only its dates and weighted hours',async()=>{
 const needId='30000000-0000-4000-8000-000000000001';
 const dates={planned_start_date:'2027-01-11',planned_end_date:'2027-01-15'};
 const need={id:needId,project_id:null,planned_hours:20,minimum_people:3,...dates};
 const input={staffingNeedId:needId,projectAbsent:true,
  needs:[need,{...need,id:'30000000-0000-4000-8000-000000000002',planned_hours:20}],
  metrics:{status:'OPEN',stage:'QUALIFICATION',commercial_outcome:null,probability_percent:35},
 };
 const {response,body,calls}=await runAvvRead(input);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(body,{opportunityId:id,needId,need:{id:needId,start:'2027-01-11',end:'2027-01-15',weightedHours:7}});
 assert.equal(calls.filter(([command])=>command==='p6_avv_detail').length,1);
 assert.deepEqual(calls.filter(([command])=>command==='from'),[['from','commercial_opportunities']]);
 const unattested=await runAvvRead({...input,omitProvenance:true});
 assert.equal(unattested.response.status,503);
 assert.ok(!unattested.calls.some(([command])=>command==='from'));
 assert.ok(calls.filter(([command])=>command==='select').every(([,columns])=>!/cost|currency|revenue|amount/.test(String(columns))));
 for(const override of [{aal:'aal1'},{resourcesAllowed:false},{partyAllowed:false},{dossierAllowed:false},{entitled:false}]){
  const denied=await runAvvRead({...input,...override});
  assert.equal(denied.response.status,403);
  assert.equal(denied.body.need,undefined);
  assert.ok(!denied.calls.some(([command])=>command==='from'));
 }
 for(const override of [{projectAbsent:false},{orderPresent:true},{needs:[{...need,project_id:projectId}]},
  {needs:[{...need,planned_start_date:null}]},{needs:[{...need,planned_end_date:'2027-02-31'}]}]){
  assert.equal((await runAvvRead({...input,...override})).body.need,null);
 }
 const href=avvDatedStaffingNeed.avvStaffingNeedHref('asteria',id,body.need);
 assert.equal(new URL(href!,'https://p6one.test').searchParams.get('charge_avv_need'),needId);
});

test('AVV never returns a project without entitlement, exact unambiguous provenance and scoped Project READ',async()=>{
 for(const options of [{entitled:false},{readAllowed:false},{ambiguous:true}]){
  const {response,body,calls}=await runAvvRead(options);
  assert.equal(response.status,200);
  assert.equal(body.linkedProjectId,null);
  if(options.entitled===false)assert.ok(!calls.some(call=>call[0]==='from'&&call[1]==='project_projects'));
 }
 const denied=await runAvvRead({dossierAllowed:false});
 assert.equal(denied.response.status,403);
 assert.equal(denied.calls.length,1);
});

test('the AVV return target is unavailable when the linked party is no longer visible',async()=>{
 const {response,body}=await runAvvRead({partyVisible:false});
 assert.equal(response.status,200);
 assert.equal(body.linkedPartyId,null);
 assert.equal(body.linkedProjectId,projectId);
});

test('the client reads all linked opportunities only after tenant-scoped Commerce READ',async()=>{
 const {response,body,calls}=await runAvvRead({readParty:true});
 assert.equal(response.status,200);
 assert.equal(body.rows.length,501);
 assert.equal(body.rows[500].code,'OPP-500');
 assert.deepEqual(calls[0],['p6one_authorize',{p_organization_id:tenantId,p_module_key:'commerce',p_permission_key:'READ'}]);
 assert.deepEqual(calls.filter(call=>call[0]==='range'),[['range',0,499],['range',500,500]]);
 assert.equal(calls.filter(call=>call[0]==='eq'&&call[1]==='third_party_id'&&call[2]===partyId).length,2);
 const denied=await runAvvRead({readParty:true,partyAllowed:false});
 assert.equal(denied.response.status,403);
 assert.equal(denied.calls.length,1);
 const invisible=await runAvvRead({readParty:true,partyVisible:false});
 assert.equal(invisible.response.status,403);
 assert.ok(!invisible.calls.some(call=>call[0]==='from'&&call[1]==='commercial_opportunities'));
 const invalid=await runAvvRead({readParty:true,partyReference:'client-slug'});
 assert.equal(invalid.response.status,400);
 assert.deepEqual(invalid.calls,[]);
});

test('exact opportunity details do not require AVV and never open without Commerce READ or a visible record',async()=>{
 const {response,body,calls}=await runAvvRead({readOpportunity:true,dossierAllowed:false});
 assert.equal(response.status,200);
 assert.deepEqual(body,{id,code:'AST-OPP-041',title:'Linked opportunity',description:'Scope',linkedPartyId:partyId,linkedProjectId:projectId,estimatedRevenue:45000.25,currency:'USD',probability:0,targetDate:'2026-11-30'});
 assert.deepEqual(calls.slice(0,6),[
  ['p6one_authorize',{p_organization_id:tenantId,p_module_key:'commerce',p_permission_key:'READ'}],
  ['from','commercial_opportunities'],['select','id,code,title,description,third_party_id,estimated_revenue,currency,probability_percent,target_date'],['eq','organization_id',tenantId],['eq','id',id],['neq','status','ARCHIVED'],
 ]);
 assert.ok(!calls.some(call=>call[0]==='p6_avv_detail'));
 for(const options of [{entitled:false},{readAllowed:false},{ambiguous:true}]){
  const result=await runAvvRead({readOpportunity:true,...options});
  assert.equal(result.response.status,200);
  assert.equal(result.body.linkedProjectId,null);
 }
 assert.equal((await runAvvRead({readOpportunity:true,partyAllowed:false})).response.status,403);
 assert.equal((await runAvvRead({readOpportunity:true,opportunityVisible:false})).response.status,403);
 const unavailable=await runAvvRead({readOpportunity:true,metrics:{estimated_revenue:' ',currency:'ZZZ',probability_percent:105,target_date:'2026-02-30'}});
 assert.equal(unavailable.response.status,200);
 for(const property of ['estimatedRevenue','currency','probability','targetDate'])assert.equal(unavailable.body[property],null);
});

test('Projet 360 opens the scoped AVV detail directly and Commerce keeps a historical fallback',()=>{
 const project=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
 const commerce=readFileSync(new URL('../../src/components/p6/P6BusinessWorkspace.tsx',import.meta.url),'utf8');
 assert.match(project,/allowedModules.includes\("commerce"\) \? projectOpportunityId\(project\) : null/);
 assert.match(project,/commerce\/workflow\?avvOpportunityId=\$\{encodeURIComponent\(sourceOpportunityId\)\}/);
 assert.match(commerce,/projectOpportunityId\(\{opportunity_id:workspace.avvOpportunityId\}\)/);
 assert.match(commerce,/activeAvvOpportunityId=m\?\.avvV1\?requestedAvvOpportunityId:null/);
 assert.match(commerce,/onSelect:\(\)=>updateWorkspace\(\{avvOpportunityId:r\.id\}\)/);
 assert.match(commerce,/opportunityId=\{activeAvvOpportunityId\} command=\{command\} onClose=\{closeAvvDossier\}/);
 assert.match(commerce,/updateWorkspace\(returnsToOpportunity\?\{avvOpportunityId:''\}:\{avvOpportunityId:'',opportunityId:''\}\)/);
 assert.match(commerce,/requestedAvvOpportunityId&&m&&!m.avvV1&&<P6EmptyState title=\{text\('Dossier AVV indisponible','Presales dossier unavailable'\)\}/);
});

test('the actual AVV drawer links only to an exact authorized opportunity and preserves the existing return when already contextual',async()=>{
 const source=readFileSync('src/components/p6/P6AvvDossier.tsx','utf8');
 const script=ts.transpileModule(source,{compilerOptions:{
  module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,
 }}).outputText;
 const ports:Record<string,unknown>={};
 const require=createRequire(import.meta.url);
 const orgId='asteria-industries';
 const dossier={opportunity:{id,title:'Presales evidence',reference:'OPP-041'},canWrite:false,needPeriodV1:false,requirements:[],risks:[],needs:[],skills:[]};
 const content=({children,actions}:{children?:React.ReactNode;actions?:React.ReactNode})=>React.createElement('section',null,actions,children);
 type QueryOptions={queryKey:unknown[];enabled:boolean;queryFn:(options:{signal:AbortSignal})=>Promise<unknown>};
 let request:QueryOptions|undefined;
 let active:{id:string;slug:string}|null={id:tenantId,slug:orgId};
 let switching=false;
 let query={isSuccess:true,isFetching:false,isPending:false,isError:false,isPlaceholderData:false,data:dossier,error:null as Error|null};
 let response=Response.json(dossier);
 const dependencies:Record<string,unknown>={
  react:React,
  'next/link':{default:({href,children}:React.PropsWithChildren<{href:string}>)=>React.createElement('a',{href},children)},
  '@tanstack/react-query':{useQuery:(input:QueryOptions)=>{
    if(input.queryKey[0]==='p6-avv'){request=input;return query;}
    return {isSuccess:false};
  }},
  '@/components/golden/GoldenPage':{},
  '@/lib/p6-ui/formatters':{},
  '@/lib/business/avv':avv,
  '@/lib/business/taxonomies':taxonomies,
  '@/lib/business/avvDatedStaffingNeed':avvDatedStaffingNeed,
  './P6Primitives':{P6Drawer:content,P6Accordion:content,P6DataTable:()=>null,P6Button:content,P6CoverageNotice:content,
   P6EmptyState:({description}:{description:string})=>React.createElement('p',null,description)},
  './P6DataTable':{P6DataTable:({columns}:{columns:{key:string;label:string}[]})=>React.createElement('span',null,...columns.map(({key,label})=>React.createElement('span',{key},label)))},
  './P6DateInput':{},
  './P6BusinessForm':{},
  './P6TenantContext':{useP6Tenant:()=>({active,allowedModules:['commerce'],loading:false,switching,error:false})},
  './p6SelectorLanguage':{useP6SelectorLanguage:()=> 'EN'},
  '@/lib/business/commerceContinuity':continuity,
  '@/lib/business/avvDossierCopy':copy,
  '@/lib/business/avvCommercialDocuments':{avvCommercialDocumentsSource:()=>null},
  './p6CommercialDocumentsCopy':{},
  '@/components/commerce/CommerceExportPolicy':{CommerceExportPolicy:content},
  '@/lib/business/commerceExportAuthority':{},
 };
 new Function('require','exports','fetch',script)((name:string)=>dependencies[name]??require(name),ports,
  async(url:string,init:RequestInit)=>{
   assert.equal(url,`/api/organizations/${orgId}/business?module=commerce&avvOpportunity=${id}&avvDocuments=1`);
   assert.equal(init.cache,'no-store');
   assert.equal(init.credentials,'same-origin');
   return response;
  });
 const render=(returnsToOpportunity=false)=>renderToStaticMarkup(React.createElement(
  ports.P6AvvDossier as React.ComponentType<Record<string,unknown>>,
  {orgId,opportunityId:id,returnsToOpportunity,onClose:()=>{},command:()=>assert.fail('Read-only action must not write')},
 ));
 assert.match(render(),new RegExp(`href="/${orgId}/commerce/workflow\\?opportunityId=${id}">Open source opportunity`));
 assert.equal(request?.enabled,true);
 assert.doesNotMatch(render(),/Planned demand start/);
 query={...query,data:{...dossier,needPeriodV1:true}};
 assert.match(render(),/Planned demand start/);
 assert.match(render(),/Planned demand end/);
 assert.match(render(true),/Back to opportunity/);
 assert.doesNotMatch(render(true),/Open source opportunity/);
 response=Response.json({...dossier,opportunity:{...dossier.opportunity,id:partyId}});
 assert.ok(request);
 await assert.rejects(request.queryFn({signal:AbortSignal.timeout(1000)}),/AVV_SOURCE_UNAVAILABLE/);
 response=new Response(null,{status:403});
 await assert.rejects(request.queryFn({signal:AbortSignal.timeout(1000)}),/AVV_OUT_OF_SCOPE/);
 query={...query,isSuccess:false,isError:true,error:Error('AVV_OUT_OF_SCOPE')};
 assert.match(render(),/This dossier is unavailable in the active organization/);
 assert.doesNotMatch(render(),/Open source opportunity/);
 query={...query,isSuccess:true,isError:false,error:null};
 switching=true;
 assert.doesNotMatch(render(),/Open source opportunity/);
 assert.equal(request.enabled,false);
 switching=false;active={id:partyId,slug:'other-organization'};
 assert.doesNotMatch(render(),/Open source opportunity/);
 assert.equal(request.enabled,false);
});

test('AVV work periods accept an exact date pair, a single day, or an explicit clear',()=>{
 const base={skillId:id,requiredLevel:3,minimumPeople:1,plannedHours:40};
 const run=(period:Record<string,unknown>)=>validateAvvPayload('SAVE_AVV_SKILL_NEED',{...base,...period});
 assert.doesNotThrow(()=>run({}));
 assert.doesNotThrow(()=>run({plannedStartDate:'',plannedEndDate:''}));
 assert.doesNotThrow(()=>run({plannedStartDate:'2028-02-29',plannedEndDate:'2028-02-29'}));
 for(const period of [
  {plannedStartDate:'2026-03-01'},
  {plannedEndDate:'2026-03-01'},
  {plannedStartDate:'',plannedEndDate:'2026-03-01'},
  {plannedStartDate:'2026-02-29',plannedEndDate:'2026-03-01'},
  {plannedStartDate:'2026-03-01',plannedEndDate:'2026-02-28'},
  {plannedStartDate:'0000-03-01',plannedEndDate:'2026-03-01'},
  {plannedStartDate:'2026-03-01T00:00:00Z',plannedEndDate:'2026-03-01'},
  {plannedStartDate:null,plannedEndDate:null},
 ])assert.throws(()=>run(period),{message:'VALIDATION_ERROR'});
});
