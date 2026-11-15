import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as records from '../../src/lib/business/qualityRecords.ts';
import {sameOriginBusinessRequest} from '../../src/lib/business/requestSecurity.ts';

const tenant='95000000-0000-4000-8000-000000000001';
const project='95000000-0000-4000-8000-000000000002';
const id='95000000-0000-4000-8000-000000000003';
const updatedAt='2026-11-14T10:00:00.123456Z',insertedAt='2026-11-14T10:01:00.000000Z';
const risk={title:'Test local',status:'accepted',response_strategy:'accept',probability:2,impact:3,mitigation_plan:'Decision rationale'};
const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts','utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
type Case={operation:'create'|'update';patch:Record<string,unknown>;approve?:boolean;write?:boolean;expectedStatus:number;error?:string;hasApproval?:boolean};
const cases:Case[]=[
 {operation:'create',patch:risk,expectedStatus:200},
 {operation:'create',patch:{...risk,impact:4},expectedStatus:403,error:'QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED',hasApproval:true},
 {operation:'create',patch:{...risk,impact:4},approve:true,expectedStatus:200,hasApproval:true},
 {operation:'create',patch:{...risk,mitigation_plan:' '},expectedStatus:400,error:'QUALITY_ACCEPTANCE_JUSTIFICATION_REQUIRED'},
 {operation:'create',patch:{...risk,residual_probability:2},expectedStatus:400,error:'QUALITY_RESIDUAL_PAIR_REQUIRED'},
 {operation:'update',patch:{impact:4},expectedStatus:403,error:'QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED',hasApproval:true},
 {operation:'update',patch:{impact:4},approve:true,expectedStatus:200,hasApproval:true},
 {operation:'update',patch:{impact:4,status:'mitigating',response_strategy:'mitigate'},expectedStatus:200},
 {operation:'update',patch:{impact:4,status:'mitigating'},expectedStatus:403,error:'QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED',hasApproval:true},
 {operation:'update',patch:{impact:3},write:false,expectedStatus:403,error:'QUALITY_WRITE_DENIED'},
];

test('the canonical Quality handler guards creation and re-scoring of accepted Project risks',async()=>{
 class AuthorizationError extends Error{}
 for(const scenario of cases){
  const permissions:string[]=[];
  const writes:{kind:string;scope:Record<string,unknown>;body:Record<string,unknown>}[]=[];
  let numbering=0;
  const stored={...risk,id,updated_at:updatedAt,organization_id:tenant,project_id:project};
  function from(table:string){
   assert.equal(table,'project_risks');
   const scope:Record<string,unknown>={};
   let patch:Record<string,unknown>|undefined;
   const query={
    select(columns:string){assert.equal(columns,writes.length||patch?'id,updated_at':'*');return query;},
    eq(key:string,value:unknown){scope[key]=value;return query;},
    update(body:Record<string,unknown>){patch=body;return query;},
    insert(body:Record<string,unknown>){writes.push({kind:'insert',scope:{},body});return query;},
    async single(){return {data:{id,updated_at:insertedAt},error:null};},
    async maybeSingle(){
     if(patch){writes.push({kind:'update',scope:{...scope},body:patch});return {data:{id,updated_at:patch.updated_at},error:null};}
     assert.deepEqual(scope,{id,organization_id:tenant,project_id:project});
     return {data:scenario.operation==='update'?stored:null,error:null};
    },
   };
   return query;
  }
  async function rpc(name:string,args:Record<string,unknown>){
   if(name==='p6one_authorize'){
    assert.equal(args.p_organization_id,tenant);
    assert.equal(args.p_module_key,'quality');
    const permission=String(args.p_permission_key);
    permissions.push(permission);
    return {data:permission==='APPROVE'?scenario.approve===true:permission==='WRITE'?scenario.write!==false:true,error:null};
   }
   if(name==='p6_project_record_detail'){
    assert.deepEqual(args,{p_tenant:tenant,p_project:project});
    return {data:{people:[]},error:null};
   }
   if(name==='p6_feature_authorized')return {data:false,error:null};
   assert.equal(name,'next_project_code');
   assert.equal(args.target_organization_id,tenant);
   assert.equal(args.code_prefix,'RISK');
   numbering++;
   return {data:'RISK-QA-01',error:null};
  }
  const deps:Record<string,unknown>={
   'next/server':{NextResponse:Response},'@/lib/supabase/server':{createClient:async()=>({from,rpc})},
   '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenant,slug:'asteria'}]})},
   '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(orgId:string,id:string)=>{assert.equal(orgId,'asteria');assert.equal(id,project);}},
   '@/lib/business/requestSecurity':{sameOriginBusinessRequest},'@/lib/business/qualityRecords':records,
   '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:AuthorizationError},
  };
  const exports:Record<string,unknown>={};
  new Function('require','exports',compiled)((name:string)=>deps[name],exports);
  const handler=exports.POST as typeof import('../../src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts').POST;
  const response=await handler(new Request('http://localhost/api/organizations/asteria/projects/'+project+'/quality',{
   method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json'},
   body:JSON.stringify({table:'project_risks',id,operation:scenario.operation,patch:scenario.patch,updatedAt}),
  }),{params:Promise.resolve({orgId:'asteria',id:project})});
  const receipt=await response.json();
  assert.equal(response.status,scenario.expectedStatus,JSON.stringify(scenario));
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(permissions,scenario.hasApproval?['READ','WRITE','APPROVE']:['READ','WRITE']);
  if(scenario.error)assert.deepEqual(receipt,{error:scenario.error});
  else assert.deepEqual(receipt,{ok:true,id,organizationId:tenant,projectId:project,updatedAt:scenario.operation==='create'?insertedAt:writes[0]?.body.updated_at});
  assert.equal(writes.length,scenario.expectedStatus===200?1:0);
  assert.equal(numbering,scenario.operation==='create'&&scenario.expectedStatus===200?1:0);
  if(writes[0]?.kind==='update')assert.deepEqual(writes[0].scope,{id,organization_id:tenant,project_id:project,updated_at:updatedAt});
  if(writes[0]?.kind==='insert')assert.deepEqual(writes[0].body,{...scenario.patch,id,code:'RISK-QA-01',organization_id:tenant,project_id:project});
 }
});

test('the shared Project and Quality form displays the known risk failures in both languages before submission',()=>{
 const form=readFileSync('src/components/quality/CanonicalQualityRecordForm.tsx','utf8');
 assert.match(form,/qualityRiskFailures\(draft\)\.map\(code=>riskWorkflowCopy\[languageKey\]\[code\]\)/);
 assert.match(form,/qualityRiskNeedsApproval\(draft\)&&query\.data\?\.canApprove!==true/);
 assert.match(form,/table==='project_risks'&&riskFailures\.length\)throw Error\(riskFailures\[0\]\)/);
 assert.match(form,/workflowFailures\.length===0/);
 assert.match(form,/qualityRiskHasAcceptance\(draft\)\?\(languageKey==='EN'\?'Acceptance rationale \*':'Justification d’acceptation \*'\)/);
 assert.match(form,/Rate both residual dimensions or leave both unassessed/);
 assert.match(form,/Renseignez les deux dimensions résiduelles/);
});
