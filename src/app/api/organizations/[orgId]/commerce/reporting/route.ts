import {NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {readAuthorizedCommerceReporting} from '@/lib/business/commerceReportingRead';
import type {CommercialOpportunityMetric} from '@/lib/business/commerceMetrics';
const headers={'Cache-Control':'private, no-store'};
/** The same normal session, canonical Commerce READ decision and tenant/RLS
 * projection as Commerce. This GET never grants WRITE/APPROVE/EXPORT. */
export async function GET(_request:Request,{params}:{params:Promise<{orgId:string}>}){
 try{
  const {orgId}=await params;
  const db=await createClient();
  const result=await readAuthorizedCommerceReporting(orgId,{context:getUiContext,readProjection:organizationId=>db.rpc('p6_business_read' as never,{p_tenant:organizationId,p_module:'commerce-reporting',p_offset:0} as never),read:input=>db.from('commercial_opportunities').select(input.columns,{count:'exact'}).eq('organization_id',input.organizationId).neq('status',input.excludeStatus).order(input.order,{ascending:false}).limit(input.limit) as unknown as PromiseLike<{data:CommercialOpportunityMetric[]|null;error:{code?:string;message:string}|null;count:number|null}>});
  return NextResponse.json(result,{headers});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  const status=code==='AUTH_REQUIRED'?401:['TENANT_DENIED','COMMERCE_READ_DENIED'].includes(code)?403:503;
  return NextResponse.json({message:status===401?'Connexion requise.':status===403?'Lecture Commerce non autorisée dans ce périmètre.':'Source commerciale indisponible ; aucun zéro de substitution.'},{status,headers});
 }
}
