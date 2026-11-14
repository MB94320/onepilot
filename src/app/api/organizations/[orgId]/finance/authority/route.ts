import {NextResponse} from 'next/server';
import {financeArtifactAuthority,financeAuthoritySubmodules,type FinanceAuthorityAction,type FinanceAuthorityScope} from '@/lib/finance/authorization';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const scopes=Object.keys(financeAuthoritySubmodules) as FinanceAuthorityScope[];
const actions:FinanceAuthorityAction[]=['read','write','export'];

/** Server projection of independent canonical and effective Finance artifact
 * authorities. Every exact submodule fails closed without grant inheritance. */
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  const {orgId}=await params;
  const url=new URL(request.url);
  const scopeValues=url.searchParams.getAll('scope');
  const actionValues=url.searchParams.getAll('action');
  const scope=scopeValues[0] as FinanceAuthorityScope|undefined;
  const action=actionValues[0] as FinanceAuthorityAction|undefined;
  if(scopeValues.length!==1||!scope||!scopes.includes(scope))return NextResponse.json({message:'Périmètre Finance invalide.'},{status:400,headers});
  if(actionValues.length>1||(actionValues.length===1&&(!action||!actions.includes(action))))return NextResponse.json({message:'Action Finance invalide.'},{status:400,headers});

  const db=await createClient();
  const decision=await financeArtifactAuthority(orgId,scope,{
   context:getUiContext,
   decide:async(organizationId,permission)=>{
    const result=await db.rpc('p6one_authorize' as never,{
     p_organization_id:organizationId,p_module_key:'finance',p_permission_key:permission,
    } as never);
    return {data:result.data,error:result.error};
   },
   guard:async(organizationId,submodule,guardAction)=>{
    try{
     await requireOrganizationAccess({
      orgId:organizationId,module:'finance',submodule,action:guardAction,authorizeMembershipRoles:false,
     });
     return {data:true,error:null};
    }catch(error){
     if(error instanceof OrganizationAuthorizationError&&(error.status===403||error.status===404))return {data:false,error:null};
     return {data:false,error};
    }
   },
  },action);
  if(action==='read'&&!decision.canRead)return NextResponse.json({message:'Lecture Finance non autorisée dans ce périmètre.'},{status:403,headers});
  if(action==='write'&&!decision.canWrite)return NextResponse.json({message:'Écriture Finance non autorisée dans ce périmètre.'},{status:403,headers});
  if(action==='export'&&!decision.canExport)return NextResponse.json({message:'Export Finance non autorisé dans ce périmètre.'},{status:403,headers});
  return NextResponse.json(decision,{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const status=code==='AUTH_REQUIRED'?401:['FINANCE_READ_DENIED','TENANT_DENIED'].includes(code)?403:503;
  const message=status===401?'Connexion requise.':status===403?'Lecture Finance non autorisée dans ce périmètre.':'La vérification des droits Finance est indisponible.';
  return NextResponse.json({message},{status,headers});
 }
}
