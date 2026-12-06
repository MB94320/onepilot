import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {financeAuthoritySubmodules} from '@/lib/finance/authorization';
import {closureArchiveScope,parseClosureArchive} from '@/lib/finance/closureArchive';
import {financeClosureTrackingReport} from '@/lib/finance/closureReport';
import {closureReviewRequest,parseClosureReviewState} from '@/lib/finance/closureReviewWorkflow';
import {buildOnepilotPdf} from '@/lib/projects/onepilotPdf';
import {OrganizationAuthorizationError,requireOrganizationAccess,ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {pulseBoundedJson} from '@/lib/server/pulseProjectAnalysis';
import {createClient} from '@/lib/supabase/server';

const noStore={'Cache-Control':'private, no-store'};
const render=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:noStore});

function queryScope(request:Request){
 const query=new URL(request.url).searchParams;
 if(query.size!==4||['kind','period','revision','language'].some(key=>query.getAll(key).length!==1))return null;
 const revision=query.get('revision');
 if(!revision||!/^[1-9][0-9]{0,9}$/.test(revision))return null;
 return {kind:query.get('kind'),period:query.get('period'),revision:Number(revision),language:query.get('language')};
}

async function archive(request:Request,orgReference:string,write:boolean){
 try{
  if(write&&(!sameOriginBusinessRequest(request)||(await cookies()).has(ROLE_SIMULATION_COOKIE)))
   return render({code:'FINANCE_REVIEW_ARCHIVE_DENIED'},403);
  const input=write?await pulseBoundedJson(request.body,4096).catch(()=>null):queryScope(request);
  const scope=closureArchiveScope(input);
  if(!scope)return render({code:'FINANCE_REVIEW_ARCHIVE_INVALID'},400);
  const ctx=await getUiContext(orgReference);
  const tenant=ctx?.tenants.find(row=>row.id===orgReference||row.slug===orgReference);
  if(!ctx||!tenant)return render({code:'FINANCE_REVIEW_ARCHIVE_DENIED'},403);
  await requireOrganizationAccess({orgId:tenant.id,module:'finance',submodule:financeAuthoritySubmodules.margins,
   action:write?'export':'view',authorizeMembershipRoles:false});
  await requireOrganizationAccess({orgId:tenant.id,module:'documents',submodule:'catalogue',action:'view',authorizeMembershipRoles:false});
  const targetTenant=tenant.id, exactScope=scope;
  const db=await createClient();
  async function command(operation:'get'|'reserve'|'publish',etag?:string){
   const response=await db.rpc('p6one_finance_closure_report_archive' as never,{p_tenant:targetTenant,p_kind:exactScope.kind,
    p_period:exactScope.period,p_revision:exactScope.revision,p_language:exactScope.language,p_operation:operation,p_etag:etag??null} as never);
   if(response.error)throw response.error;
   return response.data===null?null:parseClosureArchive(response.data,scope!,targetTenant);
  }
  if(!write)return render(await command('get'));
  const selection={scope:'organization',organizationId:tenant.id,kind:scope.kind,period:scope.period} as const;
  const {name,args}=closureReviewRequest(selection);
  const current=await db.rpc(name as never,args as never);
  if(current.error)throw current.error;
  const state=parseClosureReviewState(current.data);
  if(!state.canWrite)return render({code:'FINANCE_REVIEW_ARCHIVE_DENIED'},403);
  if(state.review?.revision!==scope.revision)return render({code:'FINANCE_REVIEW_ARCHIVE_STALE'},409);
  const config=financeClosureTrackingReport(selection,state,scope.language,undefined,'archive');
  const generatedAt=state.history.find(row=>row.revision===scope.revision)?.updatedAt;
  if(!config||!generatedAt)return render({code:'FINANCE_REVIEW_ARCHIVE_INVALID'},409);
  const logoBytes=await readFile(path.join(process.cwd(),'public/brand/p6one-saas/logo-saas-light-transparent.png'));
  const pdf=await buildOnepilotPdf({...config,generatedAt,logoBytes});
  const etag=createHash('md5').update(pdf).digest('hex');
  const reservation=await command('reserve',etag);
  if(reservation?.status==='archived')return render(reservation);
  if(reservation?.status!=='reserved')return render({code:'FINANCE_REVIEW_ARCHIVE_INVALID'},409);
  request.signal.throwIfAborted();
  const upload=await db.storage.from(reservation.bucket).upload(reservation.path,pdf,{upsert:false,contentType:'application/pdf'});
  try{
   const published=await command('publish',etag);
   if(published?.status==='archived')return render(published);
  }catch(error){if(!upload.error)throw error;}
  return render({code:'FINANCE_REVIEW_ARCHIVE_UNAVAILABLE'},503);
 }catch(error){
  if(error instanceof OrganizationAuthorizationError)return render({code:'FINANCE_REVIEW_ARCHIVE_DENIED'},error.status);
  const code=error&&typeof error==='object'&&'code' in error?error.code:'';
  return render({code:code==='PT409'?'FINANCE_REVIEW_ARCHIVE_STALE':
   code==='42501'?'FINANCE_REVIEW_ARCHIVE_DENIED':'FINANCE_REVIEW_ARCHIVE_UNAVAILABLE'},code==='PT409'?409:code==='42501'?403:503);
 }
}
export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 return archive(request,(await params).orgId,false);
}
export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){
 return archive(request,(await params).orgId,true);
}
