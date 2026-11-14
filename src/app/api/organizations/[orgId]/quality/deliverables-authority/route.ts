import {NextResponse} from 'next/server';
import {qualityDeliverablesAuthority,type QualityDeliverablesAuthorityAction} from '@/lib/business/qualityDeliverablesExportAuthority';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';

const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
const actions:QualityDeliverablesAuthorityAction[]=['read','export'];
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const actionValues=new URL(request.url).searchParams.getAll('action');
 const action=actionValues.length===1?actionValues[0] as QualityDeliverablesAuthorityAction:null;
 if(!action||!actions.includes(action))return NextResponse.json({canRead:false,canExport:false},{status:400,headers});
 try{
  const {orgId}=await params;
  let client:Awaited<ReturnType<typeof createClient>>|null=null;
  const result=await qualityDeliverablesAuthority(orgId,action,{
   context:getUiContext,
   decide:async(organizationId,permission)=>{
    client??=await createClient();
    return client.rpc('p6one_authorize' as never,{
     p_organization_id:organizationId,p_module_key:'quality',p_permission_key:permission,
    } as never);
   },
   guard:requireOrganizationAccess,
  });
  return NextResponse.json(result,{headers});
 }catch(cause){
  const code=cause instanceof Error?cause.message:'';
  const guarded=cause instanceof OrganizationAuthorizationError?cause.status:null;
  const status=guarded===401||guarded===403?guarded:code==='AUTH_REQUIRED'?401:
   ['QUALITY_READ_DENIED','QUALITY_EXPORT_DENIED'].includes(code)?403:503;
  return NextResponse.json({canRead:false,canExport:false},{status,headers});
 }
}
