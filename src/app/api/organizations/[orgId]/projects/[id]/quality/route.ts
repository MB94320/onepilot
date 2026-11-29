import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {requireProjectEditAccess} from '@/lib/server/authorization/projectEditAccess';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {isQualityRecordTable,qualityProjectProjectionFailure,qualityProjectionPeople,qualityProjectionReferences,parseQualityPatch,validateQualityRecord,qualityClosureFailures,qualityActionHasDatedResult,qualityActionNeedsEffectiveness,validateWhyTree,qualityRiskNeedsApproval,type QualityRecordTable} from '@/lib/business/qualityRecords';
import {OrganizationAuthorizationError} from '@/lib/server/authorization/requireOrganizationAccess';
import {qualityActionWorkflowFailures} from '@/lib/projects/qualityWorkflowValidation';

type Context={params:Promise<{orgId:string;id:string}>};
const headers={'Cache-Control':'private, no-store'};
async function scoped(context:Context){
 const {orgId,id}=await context.params;const ui=await getUiContext(orgId);const tenant=ui?.tenants.find(item=>item.id===orgId||item.slug===orgId);
 if(!ui||!tenant)throw Error('QUALITY_TENANT_DENIED');
 const db=await createClient();
 const authorize=async(permission:string)=>{const result=await db.rpc('p6one_authorize' as never,{p_organization_id:tenant.id,p_module_key:'quality',p_permission_key:permission} as never);if(result.error)throw Error('QUALITY_AUTHORITY_UNAVAILABLE');return result.data===true;};
 if(!await authorize('READ'))throw Error('QUALITY_READ_DENIED');
 const project=await db.rpc('p6_project_record_detail' as never,{p_tenant:tenant.id,p_project:id} as never);
 const projectionFailure=qualityProjectProjectionFailure(project.error,project.data);
 if(projectionFailure)throw Error(projectionFailure);
 const entitlement=await db.rpc('p6_feature_authorized' as never,{p_tenant:tenant.id,p_feature:'quality.capa',p_permission:'READ'} as never);
 if(entitlement.error)throw Error('QUALITY_ENTITLEMENT_UNAVAILABLE');
 return {orgId,id,db,tenant,authorize,ncEnabled:entitlement.data===true,people:qualityProjectionPeople(project.data)};
}
function failure(error:unknown){const code=error instanceof Error?error.message:'QUALITY_REQUEST_FAILED';return NextResponse.json({error:code,...(code==='BUSINESS_REFERENCE_IMMUTABLE'?{message:'La référence d’un objet existant est immuable.'}:{})},{status:code.endsWith('_UNAVAILABLE')||code.includes('_PROJECTION_')?503:/DENIED|SCOPE|AUTHORITY/.test(code)?403:/STALE|IMMUTABLE|CLOSURE|IDEMPOTENCY_CONFLICT|IMPLEMENTATION_REQUIRED|NUMBERING_LIMIT_REACHED/.test(code)?409:400,headers});}
function projectRequirementReferences(error:{code:string;message:string}|null,data:unknown){
 const failure=qualityProjectProjectionFailure(error,data);
 if(failure==='QUALITY_PROJECT_DENIED')throw Error(failure);
 if(failure)throw Error(failure.replace('PROJECT_PROJECTION','REQUIREMENT_PROJECTION'));
 return qualityProjectionReferences(data);
}
// The same public masters feed Project, AVV and Quality. No per-module copies.
export async function GET(_request:Request,context:Context){try{
 const s=await scoped(context);
 const query=(table:QualityRecordTable)=>s.db.from(table).select('*').eq('organization_id',s.tenant.id).eq('project_id',s.id).is('archived_at',null).order('created_at');
 const [risks,nc,actions,qualityWrite,canApprove]=await Promise.all([query('project_risks'),s.ncEnabled?query('project_nonconformities'):Promise.resolve({data:[],error:null}),query('project_actions'),s.authorize('WRITE'),s.authorize('APPROVE')]);
 if(risks.error||nc.error||actions.error)throw Error('QUALITY_SOURCE_UNAVAILABLE');
 const references=await s.db.rpc('p6_project_requirement_detail' as never,{p_tenant:s.tenant.id,p_project:s.id} as never);
 const links=projectRequirementReferences(references.error,references.data);
 const [auditResponses,audits]=s.ncEnabled?await Promise.all([s.db.from('project_audit_responses').select('audit_id,question_id,nonconformity_id').eq('organization_id',s.tenant.id).eq('project_id',s.id).not('nonconformity_id','is',null).is('archived_at',null),s.db.from('project_audits').select('id,audit_number,template_snapshot').eq('organization_id',s.tenant.id).eq('project_id',s.id).is('archived_at',null)]):[{data:[],error:null},{data:[],error:null}];
 if(auditResponses.error||audits.error)throw Error('QUALITY_SOURCE_UNAVAILABLE');
 const auditSources=(auditResponses.data??[]).flatMap(response=>{const audit=audits.data?.find(a=>a.id===response.audit_id);if(!audit)return [];const snapshot=audit.template_snapshot as unknown as {questions?:{id:string;code:string;theme_id:string}[]};const question=snapshot?.questions?.find(q=>q.id===response.question_id);return [{auditId:audit.id,auditNumber:audit.audit_number,questionId:response.question_id,questionCode:question?.code??'Question historique',themeId:question?.theme_id??null,ncId:response.nonconformity_id}];});
 let canWrite=false;
 if(qualityWrite){try{await requireProjectEditAccess(s.orgId,s.id);canWrite=true;}catch(error){if(!(error instanceof OrganizationAuthorizationError)||error.status>=500)throw error;}}
 return NextResponse.json({risks:risks.data,nonconformities:nc.data,actions:actions.data,people:s.people,ncEnabled:s.ncEnabled,canWrite,canApprove,sources:{gates:links.gates,requirements:links.requirements.map(({id,code,title})=>({id,code,title})),audits:auditSources}},{headers});
}catch(error){return failure(error);}}

export async function POST(request:Request,context:Context){try{
 if(!sameOriginBusinessRequest(request))throw Error('QUALITY_ORIGIN_DENIED');
 if(Number(request.headers.get('content-length')??0)>150000)throw Error('QUALITY_PAYLOAD_TOO_LARGE');
 const input=await request.json();
 if(!isQualityRecordTable(input.table)||!['create','update'].includes(input.operation)||typeof input.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.id))throw Error('QUALITY_INVALID_REQUEST');
 const s=await scoped(context);await requireProjectEditAccess(s.orgId,s.id);
 if(!await s.authorize('WRITE'))throw Error('QUALITY_WRITE_DENIED');
 if(input.table==='project_nonconformities'&&!s.ncEnabled)throw Error('QUALITY_CAPA_DENIED');
 const patch=parseQualityPatch(input.table,input.patch);
 const table=s.db.from(input.table);
 const existing=await table.select('*').eq('id',input.id).eq('organization_id',s.tenant.id).eq('project_id',s.id).maybeSingle();
 if(existing.error)throw Error('QUALITY_SOURCE_UNAVAILABLE');
 if(input.operation==='create'&&existing.data)throw Error('QUALITY_IDEMPOTENCY_CONFLICT');
 if(input.operation==='update'&&(!existing.data||existing.data.updated_at!==input.updatedAt))throw Error('QUALITY_STALE_RECORD');
 const row:Record<string,unknown>={...(existing.data??{}),...patch};validateQualityRecord(input.table,row);
 if(patch.owner_employee_id&&!s.people.some(person=>person.id===patch.owner_employee_id))throw Error('QUALITY_OWNER_SCOPE_DENIED');
 if(patch.owner_employee_id)patch.owner_name=s.people.find(person=>person.id===patch.owner_employee_id)!.name;
 if(input.table==='project_actions'){
  if(existing.data&&['source_entity_type','source_entity_id','source_reference','origin_type','origin_id','origin_reference'].some(key=>key in patch&&patch[key]!==existing.data[key as keyof typeof existing.data]))throw Error('QUALITY_ACTION_SOURCE_IMMUTABLE');
  const type=String(row.source_entity_type??row.origin_type??'manual'),source=row.source_entity_id??row.origin_id;
  const effectivenessDecision=['effective','ineffective'].includes(String(patch.effectiveness_status))
   &&patch.effectiveness_status!==existing.data?.effectiveness_status;
  if(effectivenessDecision&&!await s.authorize('APPROVE'))throw Error('QUALITY_EFFECTIVENESS_APPROVE_DENIED');
  const sources={risk:'project_risks',nonconformity:'project_nonconformities',audit:'project_audits'} as const;
  if(input.operation==='create'&&source&&!(type in sources)&&!['audit_response','gate','review','requirement','project'].includes(type))throw Error('QUALITY_ACTION_SOURCE_UNSUPPORTED');
  if(type==='audit_response'){
   if(!source||!row.origin_id||row.origin_type!=='audit')throw Error('QUALITY_ACTION_SOURCE_SCOPE_DENIED');
   const parent=await s.db.from('project_audit_responses').select('id').eq('organization_id',s.tenant.id).eq('project_id',s.id).eq('audit_id',String(row.origin_id)).eq('question_id',String(source)).is('archived_at',null).maybeSingle();
   if(parent.error||!parent.data)throw Error('QUALITY_ACTION_SOURCE_SCOPE_DENIED');
  }
  if(type in sources){if(!source)throw Error('QUALITY_ACTION_SOURCE_REQUIRED');const parent=await s.db.from(sources[type as keyof typeof sources]).select('id').eq('id',String(source)).eq('organization_id',s.tenant.id).eq('project_id',s.id).maybeSingle();if(parent.error||!parent.data)throw Error('QUALITY_ACTION_SOURCE_SCOPE_DENIED');}
  if(source&&type==='project'&&source!==s.id)throw Error('QUALITY_ACTION_SOURCE_SCOPE_DENIED');
  if(source&&['gate','review','requirement'].includes(type)){
   const projected=await s.db.rpc('p6_project_requirement_detail' as never,{p_tenant:s.tenant.id,p_project:s.id} as never);
   const links=projectRequirementReferences(projected.error,projected.data);
   const options=type==='requirement'?links.requirements:links.gates;
   if(!options.some(item=>item.id===source))throw Error('QUALITY_ACTION_SOURCE_SCOPE_DENIED');
  }
  const workflowFailures=qualityActionWorkflowFailures(row);
  if(workflowFailures.includes('proof_required'))throw Error('QUALITY_ACTION_PROOF_REQUIRED');
  if(workflowFailures.includes('effectiveness_required'))throw Error('QUALITY_EFFECTIVENESS_REQUIRED');
  const closing=patch.status==='closed';
  if(closing&&!await s.authorize('APPROVE'))throw Error('QUALITY_APPROVE_DENIED');
  let reviewActorId:string|null=null;
  if(closing||effectivenessDecision&&qualityActionNeedsEffectiveness(row)){
   const user=await s.db.auth.getUser();
   if(user.error||!user.data.user)throw Error('QUALITY_REVIEW_ACTOR_UNAVAILABLE');
   reviewActorId=user.data.user.id;
  }
  if((effectivenessDecision||closing)&&qualityActionNeedsEffectiveness(row)){
   if(!existing.data||!['done','completed'].includes(existing.data.status))throw Error('QUALITY_IMPLEMENTATION_REQUIRED');
   if(['proof_reference','evidence_url','actual_result'].some(key=>key in patch&&patch[key]!==existing.data?.[key as keyof typeof existing.data]))
    throw Error('QUALITY_IMPLEMENTATION_REQUIRED');
   if(effectivenessDecision||closing){
    const reviewDate=String(row.effectiveness_review_date??'');
    if(!qualityActionHasDatedResult(row)||reviewDate>new Date().toISOString().slice(0,10)
      ||typeof row.actual_completion_date==='string'&&reviewDate<row.actual_completion_date)
     throw Error('QUALITY_EFFECTIVENESS_REQUIRED');
   }
   const completion=await s.db.from('project_audit_events').select('actor_user_id')
    .eq('organization_id',s.tenant.id).eq('project_id',s.id).eq('entity_table','project_actions').eq('entity_id',input.id)
    .in('after_data->>status',['done','completed'])
    .or('before_data.is.null,before_data->>status.not.in.(done,completed,closed)')
    .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(1).maybeSingle();
   if(completion.error||!completion.data?.actor_user_id)throw Error('QUALITY_IMPLEMENTATION_AUDIT_UNAVAILABLE');
   if(completion.data.actor_user_id===reviewActorId)throw Error('QUALITY_INDEPENDENT_REVIEW_DENIED');
  }
  if(closing){
   patch.closure_validated=true;patch.closure_validated_by=reviewActorId;patch.closure_validated_at=new Date().toISOString();patch.closed_at=new Date().toISOString().slice(0,10);
  }
 }
 if(input.table==='project_risks'&&qualityRiskNeedsApproval(row)&&!await s.authorize('APPROVE'))
  throw Error('QUALITY_RISK_ACCEPTANCE_APPROVE_DENIED');
 if(input.table==='project_nonconformities'){
  if(validateWhyTree(patch.five_whys)){const oldTree=existing.data?.five_whys;const oldNodes=validateWhyTree(oldTree)?oldTree.nodes:[];if(patch.five_whys.nodes.some(node=>node.validated&&!oldNodes.some(old=>old.id===node.id&&JSON.stringify(old)===JSON.stringify(node)))&&!await s.authorize('APPROVE'))throw Error('QUALITY_CAUSE_APPROVE_DENIED');}
  if(patch.eight_d){const value=patch.eight_d as {team:{employeeId:string}[];effectiveness:{verifierId:string;effective:boolean|null}};if(value.team.some(member=>!s.people.some(person=>person.id===member.employeeId))||value.effectiveness.verifierId&&!s.people.some(person=>person.id===value.effectiveness.verifierId))throw Error('QUALITY_TEAM_SCOPE_DENIED');const oldEffect=(existing.data?.eight_d as {effectiveness?:unknown}|undefined)?.effectiveness;if(value.effectiveness.effective!==null&&JSON.stringify(value.effectiveness)!==JSON.stringify(oldEffect)&&!await s.authorize('APPROVE'))throw Error('QUALITY_EFFECTIVENESS_APPROVE_DENIED');}
  if(['closed','completed'].includes(String(patch.status))){
   if(!await s.authorize('APPROVE'))throw Error('QUALITY_APPROVE_DENIED');
   const actions=await s.db.from('project_actions').select('*',{count:'exact'}).eq('organization_id',s.tenant.id).eq('project_id',s.id).or(`and(source_entity_type.eq.nonconformity,source_entity_id.eq.${input.id}),and(origin_type.eq.nonconformity,origin_id.eq.${input.id})`).is('archived_at',null);
   if(actions.error||!actions.data||actions.count!==actions.data.length)throw Error('QUALITY_NC_ACTION_SOURCE_UNAVAILABLE');
   if(qualityClosureFailures({...row,id:input.id,organization_id:s.tenant.id,project_id:s.id},actions.data).length)throw Error('QUALITY_NC_CLOSURE_INCOMPLETE');
   patch.closed_at=new Date().toISOString().slice(0,10);
  }
 }
 let savedRevision: {id:string;updated_at:string|null}|null;
 if(input.operation==='create'){
  const prefix={project_risks:'RISK',project_nonconformities:'NC',project_actions:'ACT'}[input.table as QualityRecordTable];
  const sequence=await s.db.rpc('next_project_code' as never,{target_organization_id:s.tenant.id,target_year:new Date().getFullYear(),code_prefix:prefix} as never);
  if(sequence.error?.message==='NUMBERING_LIMIT_REACHED')throw Error('NUMBERING_LIMIT_REACHED');
  if(sequence.error||!sequence.data)throw Error('QUALITY_NUMBERING_UNAVAILABLE');
  const saved=await table.insert({...patch,id:input.id,code:sequence.data,organization_id:s.tenant.id,project_id:s.id} as never).select('id,updated_at').single();
  if(saved.error?.code==='23505')throw Error('QUALITY_IDEMPOTENCY_CONFLICT');
  if(saved.error)throw Error(!saved.status||saved.status===408||saved.status>=500?'QUALITY_SAVE_RECEIPT_UNAVAILABLE':'QUALITY_DATABASE_CREATE_DENIED');
  savedRevision=saved.data;
 }else{
  const updatedPatch=input.table==='project_risks'?{...patch,updated_at:new Date().toISOString()}:patch;
  const saved=await table.update(updatedPatch as never).eq('id',input.id).eq('organization_id',s.tenant.id).eq('project_id',s.id).eq('updated_at',input.updatedAt).select('id,updated_at').maybeSingle();
  if(saved.error&&(!saved.status||saved.status===408||saved.status>=500))throw Error('QUALITY_SAVE_RECEIPT_UNAVAILABLE');
  if(saved.error||!saved.data)throw Error('QUALITY_DATABASE_UPDATE_DENIED');
  savedRevision=saved.data;
 }
 if(!savedRevision||savedRevision.id!==input.id||!savedRevision.updated_at||savedRevision.updated_at===input.updatedAt)throw Error('QUALITY_SAVE_RECEIPT_UNAVAILABLE');
 return NextResponse.json({ok:true,id:input.id,organizationId:s.tenant.id,projectId:s.id,updatedAt:savedRevision.updated_at},{headers});
}catch(error){return failure(error);}}
