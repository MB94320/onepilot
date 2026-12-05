import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {normalizeDocumentIdentifier} from '@/lib/business/documentReferences';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {financeAuthoritySubmodules,financeReadAuthority} from '@/lib/finance/authorization';
import {closureAmountMinorUnits} from '@/lib/finance/closureJournalCommands';
import {financeCollectionCurrencyCode} from '@/lib/finance/collectionCurrencyCoverage';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {OrganizationAuthorizationError,requireOrganizationAccess,ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {pulseBoundedJson} from '@/lib/server/pulseProjectAnalysis';
import {createClient} from '@/lib/supabase/server';

const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
const failure=(error:string,status:number)=>NextResponse.json({error},{status,headers});
const datePattern=/^(19|20|21)\d{2}-\d{2}-\d{2}$/;

async function budgetScope(orgId:string){
 const {organizationId}=await financeReadAuthority(orgId,getUiContext);
 await requireOrganizationAccess({orgId:organizationId,module:'finance',submodule:financeAuthoritySubmodules.margins,
  action:'view',requireMembership:true,allowPlatformSuperadmin:false,authorizeMembershipRoles:false});
 return {organizationId,db:await createClient()};
}

function budgetFailure(error:unknown){
 if(error instanceof OrganizationAuthorizationError)return failure('FINANCE_BASELINE_DENIED',error.status===404?403:error.status);
 const code=error instanceof Error?error.message:'';
 if(code==='AUTH_REQUIRED')return failure(code,401);
 if(code==='FINANCE_READ_DENIED')return failure('FINANCE_BASELINE_DENIED',403);
 return failure('FINANCE_BASELINE_UNAVAILABLE',503);
}

export async function GET(request:Request,{params}:{params:Promise<{orgId:string}>}){
 const ids=new URL(request.url).searchParams.getAll('project');
 const projectId=ids.length===1?normalizeDocumentIdentifier(ids[0]):null;
 if(!projectId)return failure('FINANCE_BASELINE_INVALID_PROJECT',400);
 try{
  const {orgId}=await params;
  const {organizationId,db}=await budgetScope(orgId);
  const result=await db.rpc('p6one_finance_budget_history' as never,{p_org:organizationId,p_project:projectId} as never);
  if(result.error?.code==='42501')return failure('FINANCE_BASELINE_DENIED',403);
  const history=result.data as {organizationId?:unknown;projectId?:unknown;currency?:unknown;truncated?:unknown;versions?:unknown;
   latestVersion?:unknown;canPrepare?:unknown;draft?:unknown}|null;
  if(result.error||history?.organizationId!==organizationId||history.projectId!==projectId||
   typeof history.truncated!=='boolean'||!Array.isArray(history.versions)||history.versions.length>100||
   typeof history.latestVersion!=='number'||typeof history.canPrepare!=='boolean')
   return failure('FINANCE_BASELINE_UNAVAILABLE',503);
  return NextResponse.json({organizationId,projectId,currency:financeCollectionCurrencyCode(history.currency),
   truncated:history.truncated,versions:history.versions,latestVersion:history.latestVersion,
   canPrepare:history.canPrepare,draft:history.draft},{headers});
 }catch(error){return budgetFailure(error);}
}

export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  if(!sameOriginBusinessRequest(request)||(await cookies()).has(ROLE_SIMULATION_COOKIE))return failure('FINANCE_BASELINE_DENIED',403);
  const payload=await pulseBoundedJson(request.body,4096).catch(()=>null);
  if(!payload||typeof payload!=='object'||Array.isArray(payload))return failure('FINANCE_BASELINE_INVALID',400);
  const {project,action,version,revision,effectiveOn,budget}=payload as Record<string,unknown>;
  const projectId=normalizeDocumentIdentifier(project);
  if(!projectId||(action!=='prepare'&&action!=='approve')
   ||typeof version!=='number'||!Number.isInteger(version)||version<0||version>2147483646
   ||typeof revision!=='number'||!Number.isInteger(revision)||revision<0||revision>2147483646)
   return failure('FINANCE_BASELINE_INVALID',400);
  const minorUnits=typeof budget==='string'?(/^0+(?:[,.]0{1,2})?$/.test(budget.trim())?0:closureAmountMinorUnits(budget)):null;
  const time=typeof effectiveOn==='string'&&datePattern.test(effectiveOn)?Date.parse(effectiveOn):NaN;
  if(action==='prepare'&&(minorUnits===null||minorUnits>99999999999999||!Number.isFinite(time)||
   new Date(time).toISOString().slice(0,10)!==effectiveOn)
   ||action==='approve'&&(budget!==undefined||effectiveOn!==undefined))
   return failure('FINANCE_BASELINE_INVALID',400);

  const {orgId}=await params;
  const {organizationId,db}=await budgetScope(orgId);
  const result=await db.rpc('p6one_finance_budget_version_command' as never,{
   p_org:organizationId,p_project:projectId,p_action:action,p_version:version,p_revision:revision,
   p_effective_on:action==='prepare'?effectiveOn:null,p_budget_minor_units:action==='prepare'?minorUnits:null,
  } as never);
  if(result.error?.code==='42501')return failure('FINANCE_BASELINE_DENIED',403);
  if(result.error?.code==='40001')return failure('FINANCE_BASELINE_VERSION_CHANGED',409);
  if(result.error?.code==='22023')return failure(
   result.error.message==='FINANCE_BASELINE_DATE_BEFORE_APPROVAL'?result.error.message:'FINANCE_BASELINE_INVALID',400);
  const receipt=result.data as {projectId?:unknown;version?:unknown;status?:unknown;auditId?:unknown}|null;
  if(result.error||receipt?.projectId!==projectId||!Number.isSafeInteger(receipt.version)||
   receipt.status!==(action==='prepare'?'draft':'approved')||typeof receipt.auditId!=='string'||!/^\d+$/.test(receipt.auditId))
   return failure('FINANCE_BASELINE_UNAVAILABLE',503);
  return NextResponse.json(receipt,{headers});
 }catch(error){return budgetFailure(error);}
}
