import {NextResponse} from 'next/server';
import {pilotageAuthority,pilotageReadAuthority,type PilotageAuthorityScope} from '@/lib/pilotage/authorization';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};

/** Read-only projection of canonical Pilotage READ, WRITE and EXPORT. */
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  const {orgId}=await params;
  const url=new URL(request.url);
  const action=url.searchParams.get('action');
  const scope=url.searchParams.get('scope') as PilotageAuthorityScope|null;
  const submodules:Record<PilotageAuthorityScope,string>={dashboard:'Tableau de bord',reports:'Rapports',objectives:'Objectifs'};
  if(!scope||!submodules[scope])return NextResponse.json({message:'Périmètre Pilotage invalide.'},{status:400,headers});
  if(action&&!['read','write','export'].includes(action))return NextResponse.json({message:'Action Pilotage invalide.'},{status:400,headers});
  if(action==='read'){
   await pilotageReadAuthority(orgId,getUiContext);
   return NextResponse.json({canRead:true,canWrite:false,canExport:false},{headers});
  }
  const db=await createClient();
  const decide=async(organizationId:string,permission:'WRITE'|'EXPORT')=>{
   if(permission==='WRITE'){
    const result=await db.rpc('p6one_authorize' as never,{p_organization_id:organizationId,p_module_key:'pilotage',p_permission_key:permission} as never);
    return {data:result.data,error:result.error};
   }
   try{
    await requireOrganizationAccess({orgId:organizationId,module:'pilotage',submodule:submodules[scope],action:'export',authorizeMembershipRoles:false});
    return {data:true,error:null};
   }catch(error){
    if(error instanceof OrganizationAuthorizationError&&error.status===403)return {data:false,error:null};
    return {data:false,error};
   }
  };
  if(action==='write'||action==='export'){
   const {organizationId}=await pilotageReadAuthority(orgId,getUiContext);
   const permission=action==='write'?'WRITE':'EXPORT';
   const actionDecision=await decide(organizationId,permission);
   if(actionDecision.error)throw Error('PILOTAGE_AUTHORITY_UNAVAILABLE');
   if(actionDecision.data!==true)return NextResponse.json({message:action==='write'?'Modification Pilotage non autorisée dans ce périmètre.':'Export Pilotage non autorisé dans ce périmètre.'},{status:403,headers});
   return NextResponse.json({canRead:true,canWrite:action==='write',canExport:action==='export'},{headers});
  }
  const decision=await pilotageAuthority(orgId,{context:getUiContext,decide});
  return NextResponse.json(decision,{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const status=code==='AUTH_REQUIRED'?401:['PILOTAGE_READ_DENIED','TENANT_DENIED'].includes(code)?403:503;
  const message=status===401?'Connexion requise.':status===403?'Lecture Pilotage non autorisée dans ce périmètre.':'La vérification des droits Pilotage est indisponible.';
  return NextResponse.json({message},{status,headers});
 }
}
