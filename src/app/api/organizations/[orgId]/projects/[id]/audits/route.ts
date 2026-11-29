import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {requireProjectEditAccess} from '@/lib/server/authorization/projectEditAccess';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {qualityTargetCatalog} from '@/lib/business/qualityTargetCatalog';
import {isAuditAnswer} from '@/lib/projects/auditAssessment';
import {requirementGateLabel} from '@/lib/business/projectRequirements';
import {auditProjectRaci} from '@/lib/projects/auditProjectRaci';
import {auditPublicReadModel} from '@/lib/projects/auditPublicReadModel';
import {auditMetadataStatusAllowed} from '@/lib/projects/auditMetadataPolicy';

type Context={params:Promise<{orgId:string;id:string}>};
type Row=Record<string,unknown>;
const headers={'Cache-Control':'private, no-store'};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const text=(v:unknown,max=12000)=>typeof v==='string'?v.trim().slice(0,max):'';
const stages=['planned','prepared','auditing','findings','action_plan','verification','reevaluation','validated','closed'];
const errors:Record<string,string>={AUDIT_LEGACY_RESULT_IMMUTABLE:'Cet audit historique est terminé : son résultat, ses réponses et son référentiel sont conservés. Créez un nouvel audit pour une nouvelle évaluation.',AUDIT_INVALID_METADATA:'Vérifiez la date, le type, l’auditeur et le statut. Un statut Terminé historique peut être conservé, mais pas créé ou dégradé par les métadonnées.',AUDIT_CLOSURE_BLOCKED:'Validation impossible : des questions, réserves, NC ou actions restent à traiter.',AUDIT_TEMPLATE_INCOMPLETE:'Le référentiel Quality Target est incomplet.',AUDIT_TEMPLATE_VERSION_IMMUTABLE:'Cette version de référentiel est figée par un audit existant.',AUDIT_RESPONSE_STALE:'Cette réponse a changé ; rechargez avant de réévaluer.',AUDIT_REEVALUATION_PROOF_REQUIRED:'Une preuve est requise pour réévaluer.',AUDIT_TREATMENT_NOT_VERIFIED:'Les actions liées doivent être clôturées avec leur efficacité requise vérifiée.',AUDIT_REEVALUATION_APPROVE_DENIED:'La réévaluation exige le droit Qualité APPROVE.',AUDIT_NA_JUSTIFICATION_REQUIRED:'Justifiez la non-applicabilité.',AUDIT_VALIDATED_IMMUTABLE:'L’audit validé est immuable ; préparez un nouvel audit.',AUDIT_VALIDATION_REQUIRED:'Validez l’audit avant sa clôture.',AUDIT_TYPE_ALREADY_STARTED:'Le type est figé après la première réponse.',AUDIT_NC_LINK_IMMUTABLE:'La NC liée est conservée pour préserver la traçabilité ; traitez cet objet canonique au lieu de supprimer son lien.'};
function failure(error:unknown){const code=error instanceof Error?error.message:'AUDIT_REQUEST_FAILED';const known=Object.keys(errors).find(key=>code.includes(key));return NextResponse.json({error:known??code,message:known?errors[known]:'La demande Audit est refusée ou indisponible. Aucun enregistrement n’est confirmé.'},{status:/DENIED|FORBIDDEN/.test(code)?403:/STALE|IMMUTABLE|BLOCKED|NUMBERING_LIMIT_REACHED/.test(code)?409:400,headers});}
Object.assign(errors,{NUMBERING_LIMIT_REACHED:'Les 999 références d’audit de cette année ont été consommées.',AUDIT_REFERENCE_IMMUTABLE:'La référence d’un objet existant est immuable. Pour une création, elle est attribuée automatiquement.'});
Object.assign(errors,{AUDIT_APPROVE_DENIED:'Le droit Qualité APPROVE est requis pour cette validation.',AUDIT_THEME_QUESTIONS_NOT_VALIDATED:'Validez chaque évaluation du thème avant sa synthèse.',AUDIT_THEMES_NOT_VALIDATED:'Tous les thèmes doivent être validés avant la validation globale.',AUDIT_QUESTION_STATUS_INVALID:'Choisissez un état gouverné de l’évaluation.',AUDIT_FINDING_REQUIRED:'Renseignez le constat avant de valider une évaluation Non ou Partiel.',AUDIT_THEME_REVIEW_INVALID:'La validation doit porter sur un thème de la version figée.'});
async function scoped(context:Context){
 const {orgId,id}=await context.params;const ui=await getUiContext(orgId);const tenant=ui?.tenants.find(t=>t.id===orgId||t.slug===orgId);
 if(!ui||!tenant||!uuid(id))throw Error('AUDIT_TENANT_DENIED');
 const db=await createClient();const project=await db.rpc('p6_project_record_detail' as never,{p_tenant:tenant.id,p_project:id} as never);
 if(project.error||!project.data)throw Error('AUDIT_PROJECT_DENIED');
 const authorize=async(permission:string)=>{const r=await db.rpc('p6one_authorize' as never,{p_organization_id:tenant.id,p_module_key:'quality',p_permission_key:permission} as never);if(r.error)throw Error('AUDIT_AUTHORITY_UNAVAILABLE');return r.data===true;};
 const feature=await db.rpc('p6_feature_authorized' as never,{p_tenant:tenant.id,p_feature:'quality.capa',p_permission:'READ'} as never);
 if(feature.error||!feature.data||!await authorize('READ'))throw Error('AUDIT_READ_DENIED');
 const governance=project.data as unknown as {people:{id:string;name:string}[];versions?:Row[]};
 return {orgId,id,db,tenant,authorize,people:governance.people,projectRaci:auditProjectRaci(governance)};
}
type Scope=Awaited<ReturnType<typeof scoped>>;
Object.assign(errors,{AUDIT_TEMPLATE_REQUIRED:'Figez le référentiel avant de signer la validation ou la clôture de l’audit.',AUDIT_TEMPLATE_UNAVAILABLE:'Référentiel indisponible ou modification manuelle du snapshot interdite.',AUDIT_AUDITEE_SCOPE_DENIED:'Sélectionnez les audités parmi les ressources accessibles de cette organisation.'});
function auditMetadata(input:Row,s:Scope,previous:Row={}){
 const ids=input.auditeeIds??previous.auditee_employee_ids??[];
 if(!Array.isArray(ids)||ids.length>50||ids.some(id=>!s.people.some(person=>person.id===id)))throw Error('AUDIT_AUDITEE_SCOPE_DENIED');
 return {audit_title:input.auditTitle===undefined?previous.audit_title??null:text(input.auditTitle,240),audit_scope:input.auditScope===undefined?previous.audit_scope??null:text(input.auditScope),auditee_employee_ids:[...new Set(ids)],external_auditees:input.externalAuditees===undefined?previous.external_auditees??null:text(input.externalAuditees,2000)};
}
/** Tenant-local baseline preparation; NOT publication of a global Founder template. */
async function ensureTemplate(s:Scope){
 const read=await s.db.from('project_audit_themes').select('*').eq('organization_id',s.tenant.id).like('code','QT-V1-%');if(read.error)throw Error(read.error.message);
 const missing=qualityTargetCatalog.themes.filter(t=>!read.data.some(row=>row.code===`QT-V1-${t.id}`)).map(t=>({id:crypto.randomUUID(),organization_id:s.tenant.id,code:`QT-V1-${t.id}`,name:t.title,description:t.description,display_order:t.order,audit_scope:t.scope}));
 if(missing.length){const insert=await s.db.from('project_audit_themes').insert(missing).select('*');if(insert.error)throw Error(insert.error.message);read.data.push(...insert.data);}
 const existing=await s.db.from('project_audit_questions').select('*').eq('organization_id',s.tenant.id).like('code','QT-V1-%');if(existing.error)throw Error(existing.error.message);
 const questionRows:Row[]=[];
 for(const theme of qualityTargetCatalog.themes){
  const target=read.data.find(t=>t.code===`QT-V1-${theme.id}`);if(!target||target.name!==theme.title||target.archived_at)throw Error('AUDIT_TEMPLATE_VERSION_IMMUTABLE');
  for(const q of theme.questions){
   const code=`QT-V1-${q.sourceId}`,current=existing.data.find(row=>row.code===code) as unknown as Row|undefined;
   if(current){if(current.theme_id!==target.id||current.question_text!==q.title||Number(current.weight)!==1||current.template_id!==qualityTargetCatalog.id||current.template_version!==1||current.archived_at)throw Error('AUDIT_TEMPLATE_VERSION_IMMUTABLE');continue;}
   questionRows.push({id:crypto.randomUUID(),organization_id:s.tenant.id,theme_id:target.id,code,question_order:q.order,question_text:q.title,weight:1,mandatory:q.mandatory,critical:q.critical,template_id:qualityTargetCatalog.id,template_version:1,source_reference:code});
  }
 }
 if(questionRows.length){const insert=await s.db.from('project_audit_questions').insert(questionRows as never);if(insert.error)throw Error(insert.error.message);}
}
export async function GET(request:Request,context:Context){try{
 const s=await scoped(context);const audits=await s.db.from('project_audits').select('*').eq('organization_id',s.tenant.id).eq('project_id',s.id).is('archived_at',null).order('audit_date',{ascending:false}).order('created_at',{ascending:false});if(audits.error)throw Error('AUDIT_READ_UNAVAILABLE');
 const id=new URL(request.url).searchParams.get('auditId');const audit=id?audits.data.find(a=>a.id===id):null;if(id&&!audit)throw Error('AUDIT_SCOPE_DENIED');
 const [responses,actions,ncs,write,approve]=await Promise.all([
  audit?s.db.from('project_audit_responses').select('*').eq('organization_id',s.tenant.id).eq('project_id',s.id).eq('audit_id',audit.id).is('archived_at',null):Promise.resolve({data:[],error:null}),
  audit?s.db.from('project_actions').select('*').eq('organization_id',s.tenant.id).eq('project_id',s.id).is('archived_at',null):Promise.resolve({data:[],error:null}),
  s.db.from('project_nonconformities').select('*').eq('organization_id',s.tenant.id).eq('project_id',s.id).is('archived_at',null),s.authorize('WRITE'),s.authorize('APPROVE')]);
 if(responses.error||actions.error||ncs.error)throw Error('AUDIT_LINKS_UNAVAILABLE');
 const [legacyThemes,legacyQuestions]=audit&&!audit.template_snapshot?await Promise.all([s.db.from('project_audit_themes').select('*').eq('organization_id',s.tenant.id).order('display_order'),s.db.from('project_audit_questions').select('*').eq('organization_id',s.tenant.id).is('template_id',null).order('question_order')]):[{data:[],error:null},{data:[],error:null}];
 if(legacyThemes.error||legacyQuestions.error)throw Error('AUDIT_LEGACY_REFERENCE_UNAVAILABLE');
 const references=await s.db.rpc('p6_project_requirement_detail' as never,{p_tenant:s.tenant.id,p_project:s.id} as never);
 if(references.error)throw Error('AUDIT_EVIDENCE_UNAVAILABLE');
 const linked=references.data as unknown as {requirements:{id:string;code:string;title:string}[];gates:{id:string;label:string}[]};
 const [tasks,deliverables,risks]=await Promise.all([s.db.from('project_tasks').select('id,code,name').eq('organization_id',s.tenant.id).eq('project_id',s.id).is('archived_at',null),s.db.from('project_deliverables').select('id,code,name').eq('organization_id',s.tenant.id).eq('project_id',s.id).is('archived_at',null),s.db.from('project_risks').select('id,code,title').eq('organization_id',s.tenant.id).eq('project_id',s.id).is('archived_at',null)]);
 if(tasks.error||deliverables.error||risks.error)throw Error('AUDIT_EVIDENCE_UNAVAILABLE');
 const evidenceOptions=[...linked.requirements.map(r=>({value:`requirement:${r.id}`,label:`Exigence · ${r.code} · ${r.title}`})),...linked.gates.map(g=>({value:`gate:${g.id}`,label:`Revue / contrôle · ${requirementGateLabel(g.label)}`})),...tasks.data.map(t=>({value:`wbs:${t.id}`,label:`WBS · ${t.code} · ${t.name}`})),...deliverables.data.map(d=>({value:`deliverable:${d.id}`,label:`Livrable · ${d.code} · ${d.name}`})),...risks.data.map(r=>({value:`risk:${r.id}`,label:`Risque · ${r.code} · ${r.title}`})),...ncs.data.map(n=>({value:`nonconformity:${n.id}`,label:`NC · ${n.code} · ${n.title}`}))];
 let canWrite=false;if(write){try{await requireProjectEditAccess(s.orgId,s.id);canWrite=true;}catch{/* Never turn an authorization failure into a write grant. */}}
 const events=audit?await s.db.from('project_audit_events').select('id,created_at,actor_user_id,action,before_data,after_data').eq('organization_id',s.tenant.id).eq('project_id',s.id).eq('entity_table','project_audits').eq('entity_id',audit.id).order('created_at',{ascending:false}).limit(201):{data:[],error:null};
 const lifecycle=(events.data??[]).slice(0,200).map(event=>{const before=event.before_data as Row|null,after=event.after_data as Row|null;return {id:event.id,createdAt:event.created_at,actorId:event.actor_user_id,action:event.action,previousStage:before?.workflow_stage??null,stage:after?.workflow_stage??null,previousStatus:before?.status??null,status:after?.status??null};});
 const actorIds=[...new Set([...(responses.data as unknown as Row[]).flatMap(r=>[r.auditor_user_id,r.validated_by,...(Array.isArray(r.assessment_history)?r.assessment_history.flatMap(h=>[h.auditor_user_id,h.validated_by]):[])]),...lifecycle.map(e=>e.actorId)].filter(uuid))].slice(0,200);
 const actors=actorIds.length?await s.db.from('profiles').select('id,full_name').in('id',actorIds):{data:[],error:null};
 const actorNames=Object.fromEntries((actors.data??[]).filter(p=>p.full_name).map(p=>[p.id,p.full_name]));
 const identity=await s.db.auth.getUser();const self=identity.data.user;
 const selfName=self?.user_metadata?.full_name??self?.user_metadata?.display_name;
 if(self&&actorIds.includes(self.id)&&typeof selfName==='string'&&selfName.trim()&&!actorNames[self.id])actorNames[self.id]=selfName.trim();
 return NextResponse.json({...auditPublicReadModel({audits:audits.data,audit,legacyThemes:legacyThemes.data,legacyQuestions:legacyQuestions.data}),responses:responses.data,actions:actions.data,nonconformities:ncs.data,people:s.people,evidenceOptions,actorNames,actorNamesAvailable:!actors.error,lifecycle,historyAvailable:!events.error,historyComplete:!events.error&&(events.data?.length??0)<=200,viewerId:self?.id??null,projectRaci:s.projectRaci,canWrite,canApprove:approve,catalog:{id:qualityTargetCatalog.id,version:1,themes:22,questions:175}},{headers});
}catch(error){
 const code=error instanceof Error?error.message:'';
 if(/^AUDIT_(?:READ|AUTHORITY|LINKS|LEGACY_REFERENCE|EVIDENCE)_UNAVAILABLE$/.test(code))return NextResponse.json({error:code,message:'La lecture détaillée de l’audit est indisponible.'},{status:503,headers});
 return failure(error);
}}

export async function POST(request:Request,context:Context){try{
 if(!sameOriginBusinessRequest(request)||Number(request.headers.get('content-length')??0)>40000)throw Error('AUDIT_REQUEST_DENIED');
 const input=await request.json();const s=await scoped(context);await requireProjectEditAccess(s.orgId,s.id);if(!await s.authorize('WRITE'))throw Error('AUDIT_WRITE_DENIED');
 if(Object.hasOwn(input,'audit_number')||Object.hasOwn(input,'code'))throw Error('AUDIT_REFERENCE_IMMUTABLE');
 if(input.operation==='create'){
  if(!uuid(input.id)||!/^\d{4}-\d{2}-\d{2}$/.test(text(input.date))||!['avv','delivery','closure','internal','client'].includes(input.type)||!text(input.auditor))throw Error('AUDIT_INVALID_METADATA');
  const person=input.ownerId?s.people.find(p=>p.id===input.ownerId):null;if(input.ownerId&&!person)throw Error('AUDIT_OWNER_SCOPE_DENIED');
  const prior=await s.db.from('project_audits').select('id').eq('id',input.id).eq('organization_id',s.tenant.id).eq('project_id',s.id).maybeSingle();if(prior.error)throw Error('AUDIT_READ_UNAVAILABLE');if(prior.data)return NextResponse.json({ok:true,id:prior.data.id},{headers});
  const number=await s.db.rpc('next_project_code' as never,{target_organization_id:s.tenant.id,target_year:new Date().getFullYear(),code_prefix:'AUD'} as never);
  if(number.error?.message==='NUMBERING_LIMIT_REACHED')throw Error('NUMBERING_LIMIT_REACHED');
  if(number.error||!number.data)throw Error('AUDIT_NUMBERING_UNAVAILABLE');
  await ensureTemplate(s);
  const result=await s.db.from('project_audits').insert({id:input.id,organization_id:s.tenant.id,project_id:s.id,audit_number:number.data,audit_date:input.date,audit_type:input.type,auditor_name:text(input.auditor,200),responsible_employee_id:person?.id??null,responsible_name:person?.name??text(input.responsibleName??input.auditor,200),...auditMetadata(input,s),comments:text(input.comment),status:'planned',template_id:qualityTargetCatalog.id,template_version:1,raci_template_version:1} as never).select('id').single();if(result.error)throw Error(result.error.message);
  const refresh=await s.db.rpc('refresh_project_audit_score' as never,{target_audit_id:result.data.id} as never);if(refresh.error)throw Error(refresh.error.message);
  return NextResponse.json({ok:true,id:result.data.id},{headers});
 }
 if(!uuid(input.auditId))throw Error('AUDIT_INVALID_REQUEST');
 const read=await s.db.from('project_audits').select('*').eq('organization_id',s.tenant.id).eq('project_id',s.id).eq('id',input.auditId).single();if(read.error)throw Error('AUDIT_SCOPE_DENIED');const audit=read.data as unknown as Row;
 if(input.operation==='capture_raci'){
  if(audit.template_id!=='QUALITY_TARGET_P6ONE'||audit.raci_snapshot)throw Error('AUDIT_RACI_IMMUTABLE');
  const result=await s.db.from('project_audits').update({raci_template_version:1} as never).eq('id',input.auditId).eq('organization_id',s.tenant.id).eq('updated_at',input.updatedAt).select('id').maybeSingle();if(result.error)throw Error(result.error.message);if(!result.data)throw Error('AUDIT_RESPONSE_STALE');
 }else if(input.operation==='capture_legacy_reference'){
  if(audit.template_snapshot)throw Error('AUDIT_TEMPLATE_VERSION_IMMUTABLE');
  const result=await s.db.from('project_audits').update({template_id:'P6ONE_LEGACY_AUDIT_CAPTURE',template_version:1} as never).eq('id',input.auditId).eq('organization_id',s.tenant.id).eq('updated_at',input.updatedAt).select('id').maybeSingle();if(result.error)throw Error(result.error.message);if(!result.data)throw Error('AUDIT_RESPONSE_STALE');
 }else if(input.operation==='prepare_template'){
  if(audit.template_snapshot)throw Error('AUDIT_TEMPLATE_VERSION_IMMUTABLE');await ensureTemplate(s);
  const result=await s.db.from('project_audits').update({template_id:qualityTargetCatalog.id,template_version:1,workflow_stage:'prepared'} as never).eq('id',input.auditId).eq('organization_id',s.tenant.id).eq('updated_at',input.updatedAt).select('id').maybeSingle();if(result.error)throw Error(result.error.message);if(!result.data)throw Error('AUDIT_RESPONSE_STALE');
 }else if(input.operation==='metadata'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(text(input.date))||!['avv','delivery','closure','internal','client'].includes(input.type)||!text(input.auditor)||!auditMetadataStatusAllowed(input.status,audit.status))throw Error('AUDIT_INVALID_METADATA');
  const person=input.ownerId?s.people.find(p=>p.id===input.ownerId):null;if(input.ownerId&&!person)throw Error('AUDIT_OWNER_SCOPE_DENIED');
  const result=await s.db.from('project_audits').update({audit_date:input.date,audit_type:input.type,auditor_name:text(input.auditor,200),responsible_employee_id:person?.id??null,responsible_name:person?.name??text(input.responsibleName??input.auditor,200),...auditMetadata(input,s,audit),comments:text(input.comment),status:input.status,updated_at:new Date().toISOString()} as never).eq('id',input.auditId).eq('organization_id',s.tenant.id).eq('updated_at',input.updatedAt).select('id').maybeSingle();if(result.error)throw Error(result.error.message);if(!result.data)throw Error('AUDIT_RESPONSE_STALE');
 }else if(input.operation==='stage'){
  if(!stages.includes(input.stage))throw Error('AUDIT_WORKFLOW_INVALID');if(['validated','closed'].includes(input.stage)&&!await s.authorize('APPROVE'))throw Error('AUDIT_APPROVE_DENIED');
  const result=await s.db.from('project_audits').update({workflow_stage:input.stage} as never).eq('id',input.auditId).eq('organization_id',s.tenant.id).eq('updated_at',input.updatedAt).select('id').maybeSingle();if(result.error)throw Error(result.error.message);if(!result.data)throw Error('AUDIT_RESPONSE_STALE');
 }else if(input.operation==='theme_validation'){
  const snapshot=audit.template_snapshot as {themes:Row[]}|null;
  if(!uuid(input.themeId)||!snapshot?.themes.some(theme=>theme.id===input.themeId))throw Error('AUDIT_THEME_SCOPE_DENIED');
  if(!await s.authorize('APPROVE'))throw Error('AUDIT_APPROVE_DENIED');
  const result=await s.db.from('project_audits').update({theme_reviews:{...(audit.theme_reviews as Row??{}),[input.themeId]:{status:'validated'}}} as never).eq('id',input.auditId).eq('organization_id',s.tenant.id).eq('updated_at',input.updatedAt).select('id').maybeSingle();if(result.error)throw Error(result.error.message);if(!result.data)throw Error('AUDIT_RESPONSE_STALE');
 }else if(input.operation==='response'){
  if(!uuid(input.questionId)||!isAuditAnswer(input.answer)||!Number.isInteger(input.revision)||input.revision<0)throw Error('AUDIT_RESPONSE_INVALID');
  const snapshot=audit.template_snapshot as {questions:Row[]}|null;const question=snapshot?.questions.find(q=>q.id===input.questionId);if(!question)throw Error('AUDIT_QUESTION_SCOPE_DENIED');
  const existing=await s.db.from('project_audit_responses').select('id,revision').eq('audit_id',input.auditId).eq('question_id',input.questionId).eq('organization_id',s.tenant.id).maybeSingle();if(existing.error)throw Error('AUDIT_READ_UNAVAILABLE');const row=existing.data as unknown as {id:string;revision:number}|null;if((row?.revision??0)!==input.revision)throw Error('AUDIT_RESPONSE_STALE');
  const workflow=typeof input.workflow==='string'?input.workflow:input.answer==='no'||input.answer==='partial'?'reserved':'treated';
  if(!['in_progress','treated','reserved','reevaluate','validated'].includes(workflow))throw Error('AUDIT_QUESTION_STATUS_INVALID');
  if(workflow==='validated'&&!await s.authorize('APPROVE'))throw Error('AUDIT_APPROVE_DENIED');
  const patch={answer:input.answer,comment:text(input.comment),evidence_reference:text(input.evidence),finding:text(input.finding),nonconformity_id:input.ncId||null,owner_employee_id:input.ownerId||null,revision:input.revision+1,workflow_status:workflow};
  if(patch.nonconformity_id&&!uuid(patch.nonconformity_id)||patch.owner_employee_id&&!s.people.some(p=>p.id===patch.owner_employee_id))throw Error('AUDIT_RESPONSE_SCOPE_DENIED');
  const result=row?await s.db.from('project_audit_responses').update(patch as never).eq('id',row.id).eq('organization_id',s.tenant.id).eq('revision',row.revision).select('id').maybeSingle():await s.db.from('project_audit_responses').insert({...patch,id:crypto.randomUUID(),organization_id:s.tenant.id,project_id:s.id,audit_id:input.auditId,theme_id:question.theme_id,question_id:input.questionId} as never).select('id').single();if(result.error)throw Error(result.error.message);if(!result.data)throw Error('AUDIT_RESPONSE_STALE');
 }else throw Error('AUDIT_OPERATION_UNSUPPORTED');
 return NextResponse.json({ok:true,id:input.auditId},{headers});
}catch(error){return failure(error);}}
