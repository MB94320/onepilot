import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as records from '../../src/lib/business/qualityRecords.ts';
import {sameOriginBusinessRequest} from '../../src/lib/business/requestSecurity.ts';
import {emptyEightD,eightDSteps,parseQualityPatch,qualityClosureFailures,type WhyNode,type WhyTree} from '../../src/lib/business/qualityRecords.ts';
import {qualityActionWorkflowFailures,qualityEightDDraftFailures,qualityNcClosing,removeDraftEightDTeamMember,removeDraftWhyBranch} from '../../src/lib/projects/qualityWorkflowValidation.ts';

test('linked action completion requires a proof without treating a draft as completed',()=>{
 const linked={status:'done',source_entity_type:'risk',source_entity_id:'risk-1',proof_reference:'',evidence_url:''};
 assert.deepEqual(qualityActionWorkflowFailures(linked),['proof_required']);
 assert.deepEqual(qualityActionWorkflowFailures({...linked,status:'in_progress'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({...linked,proof_reference:'QA-42'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({status:'done',source_entity_type:'manual'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({status:'done',source_entity_type:'',origin_type:'audit_response',source_entity_id:'question-1'}),['proof_required']);
});

test('corrective NC closure requires measured effectiveness, date and actual result',()=>{
 const action={status:'closed',source_entity_type:'nonconformity',source_entity_id:'nc-1',action_category:'corrective',proof_reference:'QA-42'};
 assert.deepEqual(qualityActionWorkflowFailures(action),['effectiveness_required']);
 assert.deepEqual(qualityActionWorkflowFailures({...action,effectiveness_status:'effective',effectiveness_review_date:'2026-11-13',actual_result:'Réduction confirmée'}),[]);
 assert.deepEqual(qualityActionWorkflowFailures({...action,source_entity_type:'audit_response',action_category:'',action_type:'recurrence_prevention'}),['effectiveness_required']);
});

test('the NC closure gate is evaluated only on an explicit terminal transition',()=>{
 assert.equal(qualityNcClosing({id:'nc-1',status:'open'},{id:'nc-1',status:'closed'}),true);
 assert.equal(qualityNcClosing({id:'nc-1',status:'closed'},{id:'nc-1',status:'closed'}),false);
 assert.equal(qualityNcClosing({id:'nc-1',status:'open'},{id:'nc-1',status:'in_progress'}),false);
});

const tenant='73300000-0000-4000-8000-000000000001',project='73300000-0000-4000-8000-000000000002';
const ncId='73300000-0000-4000-8000-000000000003',capaId='73300000-0000-4000-8000-000000000004',other='73300000-0000-4000-8000-000000000005';
function completeNc(){
 const eightD=emptyEightD();
 for(const [key] of eightDSteps)eightD.steps[key]={status:'completed',summary:`Étape ${key}`,evidence:key==='d6'?'PREUVE-D6':''};
 eightD.team=[{employeeId:'11111111-1111-4111-8111-111111111111',role:'leader'}];
 eightD.effectiveness={expected:'Défaut supprimé',criterion:'Aucune récidive',reviewDate:'2026-11-13',verifierId:'22222222-2222-4222-8222-222222222222',result:'Aucune récidive observée',effective:true,comment:''};
 eightD.capitalization='Standard mis à jour';
 const five_whys={version:1 as const,nodes:[{id:'33333333-3333-4333-8333-333333333333',parentId:null,cause:'Contrôle absent',nature:'escape' as const,category:'method' as const,validated:true,evidence:'PREUVE-CAUSE'}]};
 return {id:ncId,organization_id:tenant,project_id:project,title:'Canonical NC',status:'open',eight_d:eightD,five_whys,updated_at:'2026-11-13T12:00:00Z'};
}
const approvedCapa={id:capaId,organization_id:tenant,project_id:project,source_entity_type:'nonconformity',source_entity_id:ncId,
 action_category:'',action_type:'corrective',status:'closed',closure_validated:true,effectiveness_status:'effective',effectiveness_review_date:'2026-11-13',actual_result:'Réduction confirmée',proof_reference:'QA-42'};
const conflictingCapa={...approvedCapa,origin_type:'nonconformity',origin_id:other};

test('a complete 8D needs proven corrective actions linked to this exact nonconformity',()=>{
 const nc=completeNc();
 assert.deepEqual(qualityClosureFailures(nc,[approvedCapa]),[]);
 assert.deepEqual(qualityClosureFailures(nc,[{...approvedCapa,closure_validated:false}]),['capa_not_verified']);
 assert.deepEqual(qualityClosureFailures(nc,[conflictingCapa]),['capa_link_unverified','capa_required']);
 assert.deepEqual(qualityClosureFailures(nc,[approvedCapa,{...conflictingCapa,id:other}]),['capa_link_unverified']);
 assert.deepEqual(qualityClosureFailures(nc,[approvedCapa,{...approvedCapa,source_entity_id:other}]),['capa_link_unverified','capa_required']);
 assert.deepEqual(qualityClosureFailures(nc,[{...approvedCapa,organization_id:other},{...approvedCapa,project_id:other}]),['capa_required']);
 assert.deepEqual(qualityClosureFailures(nc,[{...approvedCapa,archived_at:'2026-11-13'}]),['capa_required']);
 assert.deepEqual(qualityClosureFailures(nc,[{...approvedCapa,source_entity_type:'audit',source_entity_id:other,origin_type:'nonconformity',origin_id:ncId}]),[]);
});

test('the mounted NC closure handler requires WRITE, APPROVE, complete coverage and exact CAPA provenance',async()=>{
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const scenarios=[
  {name:'canonical proof',rows:[approvedCapa],count:1,status:200},
  {name:'write with stale receipt',rows:[approvedCapa],count:1,status:503,error:'QUALITY_SAVE_RECEIPT_UNAVAILABLE',unconfirmed:true},
  {name:'ambiguous proof',rows:[conflictingCapa],count:1,status:409,error:'QUALITY_NC_CLOSURE_INCOMPLETE'},
  {name:'truncated proof',rows:[approvedCapa],count:2,status:503,error:'QUALITY_NC_ACTION_SOURCE_UNAVAILABLE'},
  {name:'CAPA source unavailable',rows:null,count:null,status:503,error:'QUALITY_NC_ACTION_SOURCE_UNAVAILABLE'},
  {name:'foreign project proof',rows:[{...approvedCapa,project_id:other}],count:1,status:409,error:'QUALITY_NC_CLOSURE_INCOMPLETE'},
  {name:'read denied',rows:[approvedCapa],count:1,status:403,error:'QUALITY_READ_DENIED',denied:'READ'},
  {name:'write denied',rows:[approvedCapa],count:1,status:403,error:'QUALITY_WRITE_DENIED',denied:'WRITE'},
  {name:'CAPA capability absent',rows:[approvedCapa],count:1,status:403,error:'QUALITY_CAPA_DENIED',denied:'CAPA'},
  {name:'approve denied',rows:[approvedCapa],count:1,status:403,error:'QUALITY_APPROVE_DENIED',denied:'APPROVE'},
 ];
 for(const scenario of scenarios){
  const nc=completeNc(),updatedAt='2026-11-13T12:00:01.123456Z',calls:string[]=[],writes:Record<string,unknown>[]=[];
  let actionReads=0;
  const client={
   async rpc(name:string,args:Record<string,unknown>){
    if(name==='p6one_authorize'){
     assert.equal(args.p_organization_id,tenant);
     assert.equal(args.p_module_key,'quality');
     calls.push(String(args.p_permission_key));
     return {data:args.p_permission_key!==scenario.denied,error:null};
    }
    if(name==='p6_project_record_detail'){
     assert.deepEqual(args,{p_tenant:tenant,p_project:project});
     return {data:{people:[]},error:null};
    }
    assert.equal(name,'p6_feature_authorized');
    assert.equal(args.p_feature,'quality.capa');
    return {data:scenario.denied!=='CAPA',error:null};
   },
   from(table:string){
    const scope:Record<string,unknown>={};
    let patch:Record<string,unknown>|null=null;
    const query={
     eq(key:string,value:unknown){scope[key]=value;return query;},
     select(_columns:string,options?:{count?:string}){if(table==='project_actions')assert.equal(options?.count,'exact');return query;},
     or(filter:string){assert.equal(filter,"and(source_entity_type.eq.nonconformity,source_entity_id.eq."+ncId+"),and(origin_type.eq.nonconformity,origin_id.eq."+ncId+")");return query;},
     async is(key:string,value:unknown){
      assert.equal(table,'project_actions');assert.equal(key,'archived_at');assert.equal(value,null);
      assert.deepEqual(scope,{organization_id:tenant,project_id:project});
      actionReads++;
      return {data:scenario.rows,error:scenario.rows===null?{code:'SOURCE_ERROR'}:null,count:scenario.count};
     },
     update(body:Record<string,unknown>){assert.equal(table,'project_nonconformities');patch=body;return query;},
     async maybeSingle(){
      assert.equal(table,'project_nonconformities');
      assert.deepEqual(scope,{id:ncId,organization_id:tenant,project_id:project,...(patch?{updated_at:nc.updated_at}:{})});
      if(patch)writes.push(patch);
      return {data:patch?{id:ncId,updated_at:scenario.unconfirmed?nc.updated_at:updatedAt}:nc,error:null};
     },
    };
    return query;
   },
  };
  const dependencies:Record<string,unknown>={
   'next/server':{NextResponse:Response},
   '@/lib/supabase/server':{createClient:async()=>client},
   '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:tenant,slug:'asteria'}]})},
   '@/lib/server/authorization/projectEditAccess':{requireProjectEditAccess:async(org:string,id:string)=>{assert.equal(org,'asteria');assert.equal(id,project);}},
   '@/lib/business/requestSecurity':{sameOriginBusinessRequest},'@/lib/business/qualityRecords':records,
   '@/lib/server/authorization/requireOrganizationAccess':{OrganizationAuthorizationError:Error},
  };
  const exports:Record<string,unknown>={};
  new Function('require','exports',compiled)((name:string)=>dependencies[name],exports);
  const post=exports.POST as typeof import('../../src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts').POST;
  const result=await post(new Request('http://localhost/api/organizations/asteria/projects/'+project+'/quality',{
   method:'POST',headers:{Origin:'http://localhost','Content-Type':'application/json'},
   body:JSON.stringify({table:'project_nonconformities',id:ncId,operation:'update',updatedAt:nc.updated_at,patch:{status:'closed'}}),
  }),{params:Promise.resolve({orgId:'asteria',id:project})});
  assert.equal(result.status,scenario.status,scenario.name);
  assert.deepEqual(await result.json(),scenario.error?{error:scenario.error}:{ok:true,id:ncId,organizationId:tenant,projectId:project,updatedAt},scenario.name);
  const permissionCount=scenario.denied==='READ'?1:['WRITE','CAPA'].includes(String(scenario.denied))?2:3;
  assert.deepEqual(calls,['READ','WRITE','APPROVE'].slice(0,permissionCount));
  assert.equal(actionReads,scenario.denied?0:1);
  assert.equal(writes.length,scenario.status===200||scenario.unconfirmed?1:0);
  if(writes[0]){
   assert.equal(writes[0].status,'closed');
   assert.match(String(writes[0].closed_at),/^\d{4}-\d{2}-\d{2}$/);
  }
 }
});

test('a new D1 team entry and a D4 branch can be discarded without losing other NC edits or saved causes',()=>{
 const eightD=emptyEightD();
 eightD.problem.what='Defect reproduced on review';
 eightD.team=[{employeeId:'11111111-1111-4111-8111-111111111111',role:'leader'},{employeeId:'',role:'member'}];
 const cause=(id:string,parentId:string|null,text:string):WhyNode=>({id,parentId,cause:text,nature:'escape',category:'method',validated:false,evidence:''});
 const saved=cause('11111111-1111-4111-8111-111111111111',null,'Saved root');
 const added=cause('22222222-2222-4222-8222-222222222222',saved.id,'');
 const child=cause('33333333-3333-4333-8333-333333333333',added.id,'Working sub-cause');
 const other=cause('44444444-4444-4444-8444-444444444444',null,'Keep unrelated draft');
 const tree:WhyTree={version:1,nodes:[saved,added,child,other]};
 assert.deepEqual(qualityEightDDraftFailures(eightD,tree),['invalid_eight_d','invalid_cause_tree']);
 assert.throws(()=>parseQualityPatch('project_nonconformities',{eight_d:eightD,five_whys:tree}),/QUALITY_INVALID_8D/);
 const savedIds=new Set([saved.id]);
 assert.equal(removeDraftEightDTeamMember(eightD,0,1),eightD);
 assert.equal(removeDraftWhyBranch(tree,saved.id,savedIds),tree);
 assert.equal(removeDraftWhyBranch(tree,added.id,new Set([saved.id,child.id])),tree);
 const repairedEightD=removeDraftEightDTeamMember(eightD,1,1);
 const repairedTree=removeDraftWhyBranch(tree,added.id,savedIds);
 assert.deepEqual(repairedEightD.team,[eightD.team[0]]);
 assert.equal(repairedEightD.problem.what,eightD.problem.what);
 assert.deepEqual(repairedTree.nodes,[saved,other]);
 assert.deepEqual(qualityEightDDraftFailures(repairedEightD,repairedTree),[]);
 assert.deepEqual(parseQualityPatch('project_nonconformities',{eight_d:repairedEightD,five_whys:repairedTree}),{eight_d:repairedEightD,five_whys:repairedTree});
 assert.throws(()=>parseQualityPatch('project_nonconformities',{eight_d:repairedEightD,five_whys:tree}),/QUALITY_INVALID_CAUSE_TREE/);
});

test('the Project/Quality form binds the local gate while retaining server-side authorization',()=>{
 const form=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
 const route=readFileSync(new URL('../../src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts',import.meta.url),'utf8');
 const auditMigration=readFileSync(new URL('../../supabase/migrations/20261014164708_p6one_quality_target_audit_engine.sql',import.meta.url),'utf8');
 assert.match(form,/qualityActionWorkflowFailures\(draft\)\.map/);
 assert.match(form,/qualityNcClosing\(row,draft\)\?\[\s*\.\.\.ncClosureFailures/);
 assert.match(form,/qualityClosureFailures\(\{\.\.\.draft,id,eight_d:eightD,five_whys:tree\},projectActions\)/);
 assert.match(form,/A corrective action could not be confirmed as linked to this nonconformity/);
 assert.match(form,/Le rattachement d’une CAPA corrective à cette non-conformité n’a pas pu être confirmé/);
 assert.match(form,/workflowFailures\.length===0/);
 assert.match(form,/draftFailures\.length===0&&workflowFailures\.length===0/);
 assert.match(form,/index>=savedTeamCount&&<P6Button onClick=\{\(\)=>setEightD\(previous=>removeDraftEightDTeamMember/);
 assert.match(form,/!savedCauseIds\.has\(node\.id\)&&<P6Button onClick=\{\(\)=>setTree\(previous=>removeDraftWhyBranch/);
 assert.match(form,/Remove the new branch and its sub-causes/);
 assert.match(form,/Contrôles requis avant changement d’état/);
 assert.match(form,/Required checks before changing status/);
 assert.match(form,/Add evidence before completing the linked action/);
 assert.match(form,/Verify effectiveness, its review date and the actual result before corrective closure/);
 assert.match(route,/authorize\('APPROVE'\)/);
 assert.match(route,/QUALITY_ACTION_PROOF_REQUIRED/);
 assert.match(route,/QUALITY_EFFECTIVENESS_REQUIRED/);
 assert.match(route,/QUALITY_NC_CLOSURE_INCOMPLETE/);
 assert.match(auditMigration,/source_type IN \('audit','audit_response'\)/);
 assert.match(auditMigration,/coalesce\(nullif\(btrim\(NEW\.proof_reference\),''\),nullif\(btrim\(NEW\.evidence_url\),''\)\) IS NULL/);
 assert.match(auditMigration,/act\.status<>'closed' OR NOT coalesce\(act\.closure_validated,false\)/);
});
