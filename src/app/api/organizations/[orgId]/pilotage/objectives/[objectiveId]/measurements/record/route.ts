import {NextResponse} from 'next/server';
import {revalidatePath} from 'next/cache';
import {cookies} from 'next/headers';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {pilotageReadAuthority} from '@/lib/pilotage/authorization';
import {parseObjectiveMeasurementCommand} from '@/lib/pilotage/objectiveMeasurementCommand';
import {objectiveMeasurementIdPattern} from '@/lib/pilotage/objectiveMeasurementHistory';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {OrganizationAuthorizationError,requireOrganizationAccess,ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const failure=(error:string,status:number)=>NextResponse.json({ok:false,error},{status,headers});
const commandEnabled=()=>process.env.P6ONE_PILOTAGE_MEASUREMENT_COMMAND_ENABLED==='true';

/** Read-only deployment gate. This does not claim that the RPC exists: the
 * operator enables it only after the reviewed candidate has been installed. */
export async function GET(_request:Request,{params}:{params:Promise<{orgId:string;objectiveId:string}>}){
 try{
  const {orgId,objectiveId}=await params;
  if(!objectiveMeasurementIdPattern.test(objectiveId))return failure('PILOTAGE_MEASUREMENT_INVALID',400);
  await pilotageReadAuthority(orgId,getUiContext);
  return NextResponse.json({available:commandEnabled()},{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  return failure(code==='AUTH_REQUIRED'?'AUTH_REQUIRED':code==='PILOTAGE_READ_DENIED'||code==='TENANT_DENIED'?'PILOTAGE_MEASUREMENT_DENIED':'PILOTAGE_MEASUREMENT_UNAVAILABLE',
   code==='AUTH_REQUIRED'?401:code==='PILOTAGE_READ_DENIED'||code==='TENANT_DENIED'?403:503);
 }
}

/** The database command owns the atomic measurement + audit transaction.
 * This handler adds fresh tenant, canonical WRITE and effective Objectives gates. */
export async function POST(request:Request,{params}:{params:Promise<{orgId:string;objectiveId:string}>}){
 try{
  if(!sameOriginBusinessRequest(request))return failure('ORIGIN_DENIED',403);
  if((await cookies()).has(ROLE_SIMULATION_COOKIE))return failure('PILOTAGE_MEASUREMENT_DENIED',403);
  if(!commandEnabled())return failure('PILOTAGE_MEASUREMENT_UNAVAILABLE',503);
  if(Number(request.headers.get('content-length')??0)>10000)return failure('PILOTAGE_MEASUREMENT_INVALID',400);
  const {orgId,objectiveId}=await params;
  if(!objectiveMeasurementIdPattern.test(objectiveId))return failure('PILOTAGE_MEASUREMENT_INVALID',400);
  let command;
  try{command=parseObjectiveMeasurementCommand(await request.json().catch(()=>null));}
  catch{return failure('PILOTAGE_MEASUREMENT_INVALID',400);}

  const context=await getUiContext(orgId);
  const {organizationId}=await pilotageReadAuthority(orgId,async()=>context);
  const db=await createClient();
  const write=await db.rpc('p6one_authorize' as never,{
   p_organization_id:organizationId,p_module_key:'pilotage',p_permission_key:'WRITE',
  } as never);
  if(write.error)throw Error('PILOTAGE_MEASUREMENT_UNAVAILABLE');
  if(write.data!==true)return failure('PILOTAGE_MEASUREMENT_DENIED',403);
  try{
   await requireOrganizationAccess({orgId:organizationId,module:'pilotage',submodule:'Objectifs',action:'create',
    authorizeMembershipRoles:false,allowPlatformSuperadmin:false,requireMembership:true});
  }catch(error){
   if(error instanceof OrganizationAuthorizationError&&(error.status===403||error.status===404))return failure('PILOTAGE_MEASUREMENT_DENIED',403);
   throw error;
  }
  const result=await db.rpc('p6_record_pilotage_objective_measurement' as never,{
   p_organization:organizationId,p_objective:objectiveId.toLowerCase(),p_request:command.requestId,
   p_date:command.measuredOn,p_value:command.measuredValue,p_confidence:command.confidencePercent,
   p_source_reference:command.sourceReference,p_comment:command.comment,
  } as never);
  if(result.error){
   const code=result.error.code;
   if(code==='42501')return failure('PILOTAGE_MEASUREMENT_DENIED',403);
   if(code==='22023')return failure('PILOTAGE_MEASUREMENT_INVALID',400);
   if(code==='23505')return failure('PILOTAGE_MEASUREMENT_CONFLICT',409);
   return failure('PILOTAGE_MEASUREMENT_UNAVAILABLE',503);
  }
  const receipt=result.data as {id?:unknown;objectiveId?:unknown;date?:unknown}|null;
  if(receipt?.id!==command.requestId||receipt.objectiveId!==objectiveId.toLowerCase()||receipt.date!==command.measuredOn)return failure('PILOTAGE_MEASUREMENT_UNAVAILABLE',503);
  revalidatePath(`/${encodeURIComponent(orgId)}/pilotage`);
  return NextResponse.json({ok:true,id:receipt.id,objectiveId:receipt.objectiveId,date:receipt.date},{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  return failure(code==='AUTH_REQUIRED'?'AUTH_REQUIRED':code==='PILOTAGE_READ_DENIED'||code==='TENANT_DENIED'?'PILOTAGE_MEASUREMENT_DENIED':'PILOTAGE_MEASUREMENT_UNAVAILABLE',
   code==='AUTH_REQUIRED'?401:code==='PILOTAGE_READ_DENIED'||code==='TENANT_DENIED'?403:503);
 }
}
