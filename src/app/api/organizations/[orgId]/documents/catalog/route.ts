import {NextResponse} from 'next/server';
import {documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {documentCatalogueProjection,documentCatalogueColumns,qualityDocumentProjection} from '@/lib/business/documentReferences';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {PILOT_ROUTE_POLICIES} from '@/lib/server/authorization/pilotRoutes';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {deliverableEvidenceCode,projectCatalogueEvidence,readDeliverableEvidenceScope} from '@/lib/projects/deliverableDocumentEvidence';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const evidenceFailure=(status:number)=>NextResponse.json({
 error:status===400?'INVALID_EVIDENCE_SCOPE':status===401?'AUTH_REQUIRED':status===403?'EVIDENCE_READ_DENIED':'EVIDENCE_SOURCE_UNAVAILABLE',
},{status,headers});

async function readDeliveryEvidence(request:Request,params:Promise<{orgId:string}>,search:URLSearchParams){
 const scope=readDeliverableEvidenceScope(search);
 if(!scope)return evidenceFailure(400);
 try{
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  const {organizationId}=await documentReadAuthority(orgId,async()=>context);
  if(!context?.allowedModules.includes('projects'))return evidenceFailure(403);
  const {projectId,recordId,kind}=scope;
  const access=await requireOrganizationAccess({orgId:organizationId,...PILOT_ROUTE_POLICIES.projectDetail,resource:{type:'project',id:projectId}});
  if(access.organizationId!==organizationId)return evidenceFailure(403);
  const db=await createClient();
  const authorization=await db.rpc('p6one_authorize' as never,{
   p_organization_id:organizationId,p_module_key:'projects',p_permission_key:'READ',p_scope_key:'project',p_scope_id:projectId,
  } as never).abortSignal(request.signal);
  if(authorization.error)return evidenceFailure(503);
  if(authorization.data!==true)return evidenceFailure(403);

  const project=await db.from('project_projects').select('id,organization_id,archived_at')
   .eq('organization_id',organizationId).eq('id',projectId).is('archived_at',null).abortSignal(request.signal).maybeSingle();
  if(project.error)return evidenceFailure(503);
  if(project.data?.id!==projectId||project.data.organization_id!==organizationId||project.data.archived_at!==null)return evidenceFailure(403);

  const delivery=await db.from('project_deliverables')
   .select('id,organization_id,project_id,archived_at,evidence_url,acceptance_decision,acceptance_comment')
   .eq('organization_id',organizationId).eq('project_id',projectId).eq('id',recordId)
   .is('archived_at',null).abortSignal(request.signal).maybeSingle();
  if(delivery.error)return evidenceFailure(503);
  if(delivery.data?.id!==recordId||delivery.data.organization_id!==organizationId||delivery.data.project_id!==projectId||
     delivery.data.archived_at!==null)return evidenceFailure(403);

  const reference=deliverableEvidenceCode(delivery.data,kind);
  if(!reference)return NextResponse.json({organizationId,...scope,reference,state:'unmatched'},{headers});
  const result=await db.from('platform_document_catalog')
   .select('id,organization_id,code,title,status,download_url,archived_at',{count:'exact'})
   .eq('organization_id',organizationId).eq('code',reference).is('archived_at',null)
   .order('id').limit(2).abortSignal(request.signal);
  if(result.error||!result.data||result.count===null||result.data.length!==Math.min(2,result.count))return evidenceFailure(503);
  return NextResponse.json({organizationId,...scope,reference,...projectCatalogueEvidence(result.data,organizationId,reference)},{headers});
 }catch(error){
  if(error instanceof OrganizationAuthorizationError){
   if(error.status===401)return evidenceFailure(401);
   if(error.status===403||error.status===404)return evidenceFailure(403);
  }
  if(error instanceof Error){
   if(error.message==='AUTH_REQUIRED')return evidenceFailure(401);
   if(error.message==='TENANT_DENIED'||error.message==='DOCUMENT_READ_DENIED')return evidenceFailure(403);
  }
  return evidenceFailure(503);
 }
}

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}) {
 const search=new URL(request.url).searchParams;
 const view=search.get('view');
 if(search.getAll('view').includes('delivery-evidence'))return readDeliveryEvidence(request,params,search);
 if(view&&view!=='quality')return NextResponse.json({message:'Vue documentaire invalide.'},{status:400,headers});
 try{
  const {orgId}=await params;
  const quality=view==='quality';
  const {organizationId}=await documentReadAuthority(orgId,getUiContext,quality?'quality':'documents');
  const db=await createClient();
  const rows=await resourcePagedCollection<Record<string,unknown>>((from,to)=>{
   const query=db.from('platform_document_catalog').select(documentCatalogueColumns,{count:'exact'})
    .eq('organization_id',organizationId).is('archived_at',null).order('id').range(from,to);
   return quality?query.eq('module_key','quality'):query;
  },row=>String(row.id??''));
  return NextResponse.json({rows:quality?qualityDocumentProjection(rows,organizationId):documentCatalogueProjection(rows,organizationId)},{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const status=code==='AUTH_REQUIRED'?401:code==='DOCUMENT_READ_DENIED'?403:503;
  return NextResponse.json({message:status===401?'Connexion requise.':status===403?'Lecture du catalogue non autorisée.':'Le catalogue documentaire est indisponible.'},{status,headers});
 }
}
