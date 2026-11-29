import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {requireProjectEditAccess} from '@/lib/server/authorization/projectEditAccess';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {auditSummaryColumns,auditThemeColumns,auditQuestionColumns,auditPublicReadModel} from '@/lib/projects/auditPublicReadModel';
import {auditRegistryEntries} from '@/lib/projects/auditRegistry';
import {auditAuthorityProjectBatch,auditAuthorityProjectId} from '@/lib/projects/auditExportAuthority';
type Row=Record<string,unknown>;
const headers={'Cache-Control':'private, no-store'};
/** Read-only central projection. Normal session and existing RLS/guards only. */
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){try{
 const {orgId}=await params,ui=await getUiContext(orgId),tenant=ui?.tenants.find(t=>t.id===orgId||t.slug===orgId);
 if(!tenant) return NextResponse.json({message:'Organisation non accessible.'},{status:403,headers});
 const db=await createClient();
 const searchParams=new URL(request.url).searchParams;
 const authority=searchParams.get('view');
 const [read,feature]=await Promise.all([
  db.rpc('p6one_authorize' as never,{p_organization_id:tenant.id,p_module_key:'quality',p_permission_key:'READ'} as never),
  db.rpc('p6_feature_authorized' as never,{p_tenant:tenant.id,p_feature:'quality.capa',p_permission:'READ'} as never),
 ]);
 if(read.error||feature.error)throw Error('AUTHORITY_UNAVAILABLE');
 if(read.data!==true||feature.data!==true)return NextResponse.json({message:'Lecture des audits non autorisée dans ce périmètre.'},{status:403,headers});
 async function projectReadable(id:string){
  const access=await db.rpc('p6_project_record_detail' as never,{p_tenant:tenant!.id,p_project:id} as never);
  if(access.error){
   if(access.error.code==='42501')return false;
   throw Error('PROJECT_AUTHORITY_UNAVAILABLE');
  }
  return Boolean(access.data);
 }
 async function canExport(){
  // Quality exports use the explicit submodule grant, as Documents and HR do.
  // Canonical READ, CAPA access and the project scope remain independent gates.
  try{
   await requireOrganizationAccess({orgId:tenant!.id,module:'quality',submodule:'quality.audits',action:'export',requireMembership:true,authorizeMembershipRoles:false,allowPlatformSuperadmin:false});
   return true;
  }catch(error){
   if(error instanceof OrganizationAuthorizationError&&error.status<500)return false;
   throw error;
  }
 }
 if(authority==='read-authority'||authority==='export-authority'){
  const ids=searchParams.getAll('projectId');
  if(searchParams.getAll('view').length!==1||!ids.length||ids.length>auditAuthorityProjectBatch||new Set(ids.map(id=>id.toLowerCase())).size!==ids.length||ids.some(id=>!auditAuthorityProjectId.test(id))){
   return NextResponse.json({message:'Périmètre Audit invalide.'},{status:400,headers});
  }
  if(authority==='export-authority'&&!await canExport()||!(await Promise.all(ids.map(projectReadable))).every(Boolean)){
   return NextResponse.json({message:'Action Audit non autorisée dans ce périmètre.'},{status:403,headers});
  }
  return NextResponse.json({authorized:true},{headers});
 }
 const write=await db.rpc('p6one_authorize' as never,{p_organization_id:tenant.id,p_module_key:'quality',p_permission_key:'WRITE'} as never);
 if(write.error)throw Error('AUTHORITY_UNAVAILABLE');
 async function rows(table:string,columns:string){
  const result:Row[]=[];
  for(let offset=0;offset<10000;offset+=500){
   const page=await db.from(table as never).select(columns).eq('organization_id',tenant!.id).is('archived_at',null).order('id').range(offset,offset+499);
   if (page.error) {
    const schemaUnavailable = page.error.code === '42703' || page.error.code === 'PGRST204';
    const column = schemaUnavailable && [...columns.split(','), 'archived_at', 'organization_id', 'id']
      .find(name => name !== '*' && new RegExp('\\b' + name + '\\b').test(page.error.message));
    console.error('[quality-audit-read] source=%s code=%s column=%s', table, page.error.code, column || 'unknown');
    throw Error(schemaUnavailable ? 'SOURCE_SCHEMA_UNAVAILABLE' : 'SOURCE_UNAVAILABLE');
   }
   const data=page.data as unknown as Row[];result.push(...data);if(data.length<500)return result;
  }
  throw Error('SCOPE_TOO_LARGE'); // Never present a truncated aggregate as exhaustive.
 }
 const [projectRows,audits,themes,questions,responses,actions,ncs]=await Promise.all([
  rows('project_projects','id,code,name'),rows('project_audits',`${auditSummaryColumns},template_snapshot,result_snapshot`),
  rows('project_audit_themes',auditThemeColumns),rows('project_audit_questions',auditQuestionColumns),
  rows('project_audit_responses','*'),rows('project_actions','*'),rows('project_nonconformities','*'),
 ]);
 const projects=(await Promise.all(projectRows.map(async p=>{
  if(!await projectReadable(String(p.id)))return null;
  let canWrite=false;if(write.data===true){try{await requireProjectEditAccess(orgId,String(p.id));canWrite=true;}catch(error){if(!(error instanceof OrganizationAuthorizationError)||error.status>=500)throw error;}}
  return {id:String(p.id),code:String(p.code),name:String(p.name),canWrite};
 }))).filter(p=>p!==null);
 const projectIds=new Set(projects.map(p=>p.id)),scopedAudits=audits.filter(a=>projectIds.has(String(a.project_id)));
 if(searchParams.get('view')==='registry')return NextResponse.json({organizationId:tenant.id,projects,audits:auditRegistryEntries(scopedAudits,projects,themes,questions,responses,actions,ncs),canExport:await canExport().catch(()=>false)},{headers});
 // Preserve the pre-existing chart/portfolio contract. Strip internal design
 // provenance recursively; this compatibility projection never mutates a snapshot.
 return NextResponse.json(auditPublicReadModel({projects,audits:scopedAudits,themes,questions,responses:responses.filter(r=>projectIds.has(String(r.project_id))),actions:actions.filter(r=>projectIds.has(String(r.project_id))),ncs:ncs.filter(r=>projectIds.has(String(r.project_id)))}),{headers});
}catch(error){
 if(error instanceof Error&&error.message==='TENANT_DENIED') return NextResponse.json({message:'Organisation non accessible.'},{status:403,headers});
 if(error instanceof Error&&error.message==='SOURCE_SCHEMA_UNAVAILABLE')return NextResponse.json({code:'SOURCE_SCHEMA_UNAVAILABLE',message:'Le schéma des audits est incompatible avec le workflow structuré. Les résumés historiques restent consultables dans la vue d’ensemble Qualité.'},{status:503,headers});
 return NextResponse.json({message:error instanceof Error&&error.message==='SCOPE_TOO_LARGE'?'Périmètre trop volumineux : aucun total partiel n’est présenté. Réduisez le périmètre avant la recette exhaustive.':error instanceof Error&&error.message==='AUTHORITY_UNAVAILABLE'?'Le service d’autorisation des audits est indisponible. Aucun accès de substitution n’est accordé.':error instanceof Error&&error.message==='PROJECT_AUTHORITY_UNAVAILABLE'?'Le périmètre Projet des audits ne peut pas être vérifié. Aucun total n’est présenté.':'Lecture des audits indisponible. Réessayez sans modifier les droits.'},{status:503,headers});}}
