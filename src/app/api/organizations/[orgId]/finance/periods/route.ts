import {NextResponse} from 'next/server';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {financeAuthoritySubmodules,financeReadAuthority} from '@/lib/finance/authorization';
import {executeFinancePeriodCommand,FinancePeriodCommandError} from '@/lib/finance/periodCommandServer';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import type {TablesInsert,TablesUpdate} from '@/lib/supabase/database.types';
import {cookies} from 'next/headers';
import {ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {OrganizationAuthorizationError,requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const failure=(error:string,status:number)=>NextResponse.json({error},{status,headers});

export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  if(!sameOriginBusinessRequest(request))return failure('ORIGIN_DENIED',403);
  if((await cookies()).has(ROLE_SIMULATION_COOKIE))return failure('FINANCE_WRITE_DENIED',403);
  if(Number(request.headers.get('content-length')??0)>30000)return failure('FINANCE_PERIOD_INVALID_REQUEST',400);
  const input=await request.json().catch(()=>null);
  const {orgId}=await params;
  const db=await createClient();
  const saved=await executeFinancePeriodCommand(orgId,input,{
   resolveTenant:async reference=>(await financeReadAuthority(reference,getUiContext)).organizationId,
   authorizeCanonicalWrite:async organizationId=>{
    const decision=await db.rpc('p6one_authorize' as never,{
      p_organization_id:organizationId,p_module_key:'finance',p_permission_key:'WRITE',
     } as never);
    if(decision.error)throw new FinancePeriodCommandError('FINANCE_AUTHORITY_UNAVAILABLE',503);
    return decision.data===true;
   },
   authorizeScopes:async(organizationId,scopes,operation)=>{
    await Promise.all(scopes.map(scope=>requireOrganizationAccess({
     orgId:organizationId,module:'finance',submodule:financeAuthoritySubmodules[scope],
     action:operation==='create'?'create':'edit',authorizeMembershipRoles:false,
     allowPlatformSuperadmin:false,requireMembership:true,
    }).catch(error=>{
     if(error instanceof OrganizationAuthorizationError)throw new FinancePeriodCommandError(error.code,error.status);
     throw new FinancePeriodCommandError('FINANCE_AUTHORITY_UNAVAILABLE',503);
    })));
    return true;
   },
   projectExists:async(organizationId,projectId)=>{
    const project=await db.from('project_projects').select('id').eq('id',projectId)
     .eq('organization_id',organizationId).is('archived_at',null).maybeSingle();
    if(project.error)throw new FinancePeriodCommandError('FINANCE_PERIOD_SOURCE_UNAVAILABLE',503);
    return Boolean(project.data);
   },
   readPeriod:async({organizationId,projectId,recordId,periodStart})=>{
    const period=await db.from('project_financial_periods').select('*').eq('id',recordId)
     .eq('organization_id',organizationId).eq('project_id',projectId).eq('period_start',periodStart)
     .is('archived_at',null).maybeSingle();
    if(period.error)throw new FinancePeriodCommandError('FINANCE_PERIOD_SOURCE_UNAVAILABLE',503);
    return period.data as unknown as Record<string,unknown>|null;
   },
   createPeriod:async row=>{
    const result=await db.from('project_financial_periods').insert(row as TablesInsert<'project_financial_periods'>)
     .select('id,updated_at').maybeSingle();
    if(result.error?.code==='23505')throw new FinancePeriodCommandError('FINANCE_PERIOD_DUPLICATE',409);
    if(result.error?.code==='42501')throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
    if(result.error||!result.data)throw new FinancePeriodCommandError('FINANCE_PERIOD_SAVE_UNCONFIRMED',503);
    return {id:result.data.id,updatedAt:result.data.updated_at};
   },
   updatePeriod:async({organizationId,projectId,recordId,periodStart,expectedUpdatedAt},patch)=>{
    const result=await db.from('project_financial_periods').update(patch as TablesUpdate<'project_financial_periods'>)
     .eq('id',recordId).eq('organization_id',organizationId).eq('project_id',projectId)
     .eq('period_start',periodStart).eq('updated_at',expectedUpdatedAt).is('archived_at',null)
     .select('id,updated_at').maybeSingle();
    if(result.error?.code==='42501')throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
    if(result.error)throw new FinancePeriodCommandError('FINANCE_PERIOD_SAVE_UNCONFIRMED',503);
    return result.data?{id:result.data.id,updatedAt:result.data.updated_at}:null;
   },
  });
  return NextResponse.json({ok:true,recordId:saved.id,updatedAt:saved.updatedAt},{headers});
 }catch(error){
  if(error instanceof FinancePeriodCommandError)return failure(error.code,error.status);
  const code=error instanceof Error?error.message:'';
  if(code==='AUTH_REQUIRED')return failure(code,401);
  if(code==='FINANCE_READ_DENIED'||code==='TENANT_DENIED')return failure('FINANCE_WRITE_DENIED',403);
  if(code.startsWith('FINANCE_PERIOD_INVALID_'))return failure(code,400);
  return failure('FINANCE_PERIOD_COMMAND_UNAVAILABLE',503);
 }
}
