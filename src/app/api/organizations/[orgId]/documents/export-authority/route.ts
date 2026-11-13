import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {documentExportAuthority,documentReadAuthority} from '@/lib/business/documentExportAuthority';
import {requireOrganizationAccess,OrganizationAuthorizationError} from '@/lib/server/authorization/requireOrganizationAccess';
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
/** Read-only projection of existing canonical READ and EXPORT. No role-based
 * shortcut, new grant, data read or cached authorization decision. */
export async function GET(_request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  const {orgId}=await params;
  if(new URL(_request.url).searchParams.get('action')==='read'){
   await documentReadAuthority(orgId,getUiContext);
   return NextResponse.json({canRead:true},{headers});
  }
  const decision=await documentExportAuthority(orgId,{context:getUiContext,decide:async organizationId=>{
   try{await requireOrganizationAccess({orgId:organizationId,module:'documents',submodule:'catalogue',action:'export',authorizeMembershipRoles:false});return {data:true,error:null};}
   catch(error){if(error instanceof OrganizationAuthorizationError&&error.status===403)return {data:false,error:null};throw error;}
  }});
  if(new URL(_request.url).searchParams.get('action')==='export'&&!decision.canExport)return NextResponse.json({message:'Export documentaire non autorisé dans ce périmètre.'},{status:403,headers});
  return NextResponse.json(decision,{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const status=code==='AUTH_REQUIRED'||error instanceof OrganizationAuthorizationError&&error.status===401?401:['DOCUMENT_READ_DENIED','TENANT_DENIED'].includes(code)||error instanceof OrganizationAuthorizationError&&[403,404].includes(error.status)?403:503;
  return NextResponse.json({message:status===401?'Connexion requise.':status===403?'Lecture documentaire non autorisée dans ce périmètre.':'La vérification des droits documentaires est indisponible.'},{status,headers});
 }
}
