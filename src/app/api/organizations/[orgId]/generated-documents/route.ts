import {NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {requireOrganizationAccess,OrganizationAuthorizationError} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {commercialPdfConfig,type CommercialPdfData} from '@/lib/business/commercialPdf';
import {buildOnepilotPdf} from '@/lib/projects/onepilotPdf';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store'};
async function handle(request:Request,orgId:string,create:boolean){
 try{
  if(create&&!sameOriginBusinessRequest(request))return NextResponse.json({message:'Origine non autorisée.'},{status:403,headers});
  const ctx=await getUiContext(orgId),tenant=ctx?.tenants.find(t=>t.id===orgId||t.slug===orgId);
  if(!ctx||!tenant||!ctx.allowedModules.includes('commerce')||!ctx.allowedModules.includes('documents'))throw Error('TENANT_DENIED');
  await requireOrganizationAccess({orgId:tenant.id,module:'documents',submodule:'catalogue',action:'export',authorizeMembershipRoles:false});
  const body=create?await request.json():{},documentId=create?null:new URL(request.url).searchParams.get('documentId');
  const ptf=create&&body.kind==='PTF_CLIENT_PROPOSAL';
  if(create&&(Object.keys(body).some(k=>!(ptf?['ptfVersionId','kind','requestId','reason']:['costingId','kind','requestId','reason']).includes(k))||!uuid.test((ptf?body.ptfVersionId:body.costingId)??'')||!uuid.test(body.requestId??'')||!['TECHNICAL_SHEET','CLIENT_PROPOSAL','PTF_CLIENT_PROPOSAL'].includes(body.kind)||typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>2000)||!create&&!uuid.test(documentId??''))throw Error('VALIDATION_ERROR');
  const db=await createClient(),result=ptf?await db.rpc('p6_ptf_command' as never,{p_tenant:tenant.id,p_operation:'GENERATE_PTF_CLIENT_DOCUMENT',p_request:body.requestId,p_target:body.ptfVersionId,p_payload:{},p_reason:body.reason} as never):await db.rpc('p6_generated_document' as never,{p_tenant:tenant.id,p_document:documentId,p_costing:create?body.costingId:null,p_kind:create?body.kind:null,p_request:create?body.requestId:null,p_reason:create?body.reason:null} as never);
  if(result.error)throw Error(result.error.message);
  const data=result.data as unknown as {documentId:string;pdfData:CommercialPdfData};
  const logoBytes=await readFile(path.join(process.cwd(),'public/brand/p6one-saas/logo-saas-light-transparent.png'));
  const bytes=await buildOnepilotPdf({...commercialPdfConfig(data.pdfData),logoBytes});
  return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="p6one-${data.documentId}.pdf"`,'X-Document-Id':data.documentId}});
 }catch(e){const message=e instanceof Error?e.message:'';const authorityStatus=e instanceof OrganizationAuthorizationError?e.status:null;const denied=/TENANT_DENIED|ROLE_DENIED|GRANT_DENIED|ENTITLEMENT_DENIED/.test(message)||authorityStatus===403||authorityStatus===404;return NextResponse.json({message:authorityStatus===401?'Connexion requise.':denied?'Ce document ne vous est pas autorisé.':/STALE|NOT_PUBLISHED/.test(message)?'Sélectionnez le dernier chiffrage publié.':'Le document n’a pas pu être généré. Aucun succès n’est simulé.'},{status:authorityStatus===401?401:denied?403:400,headers});}
}
export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){return handle(request,(await params).orgId,true);}
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){return handle(request,(await params).orgId,false);}
