import {readCompatibleCommerceCockpit,commerceReadCoverage} from '@/lib/business/commerceReadCompatibility';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6CommerceCockpit,P6CommerceCockpitUnavailable} from '@/components/p6/P6CommerceCockpit';
import {P6CommerceCockpitHeader} from '@/components/p6/P6CommerceCockpitHeader';
import {CommerceExportPolicy} from '@/components/commerce/CommerceExportPolicy';
import type {CommercialOpportunityMetric,CommercialOrganizationMetric} from '@/lib/business/commerceMetrics';
export default async function CommerceOverviewPage({params}:{params:Promise<{orgId:string}>}) {
 const {orgId}=await params;const context=await getUiContext(orgId);
 if(!context)redirect('/login');
 if(!context.allowedModules.includes('commerce'))return <P6CommerceCockpitUnavailable reason="denied" orgId={orgId}/>;
 const supabase=await createClient();
 const organizationResult=/^[0-9a-f-]{36}$/i.test(orgId)?await supabase.from('organizations').select('id,name').eq('id',orgId).maybeSingle():await supabase.from('organizations').select('id,name').eq('slug',orgId).maybeSingle();
 if(organizationResult.error||!organizationResult.data)return <P6CommerceCockpitUnavailable reason="organization" orgId={orgId}/>;
 const organization=organizationResult.data;
 const [opportunitiesResult,organizationsResult,exportDecision]=await Promise.all([
  readCompatibleCommerceCockpit<CommercialOpportunityMetric>(columns=>supabase.from("commercial_opportunities").select(columns,{count:'exact'}).eq('organization_id',organization.id).neq('status','ARCHIVED').order('created_at',{ascending:false}).limit(500) as unknown as PromiseLike<{data:CommercialOpportunityMetric[]|null;error:{code?:string;message:string}|null;count:number|null}>),
  supabase.from("external_organizations").select('id,legal_name,roles,address,status',{count:'exact'}).eq('organization_id',organization.id).neq('status','ARCHIVED').order('legal_name').limit(500),
  supabase.rpc('p6one_authorize' as never,{p_organization_id:organization.id,p_module_key:'commerce',p_permission_key:'EXPORT'} as never),
 ]);
 for(const [source,result] of [['opportunities',opportunitiesResult],['organizations',organizationsResult]] as const){if(result.error)console.error('[commerce-cockpit-read]',{source,code:result.error.code,missingColumn:result.error.code==='42703'?result.error.message.match(/column [\w.]+/)?.[0]:undefined});}
 const header=<P6CommerceCockpitHeader organisation={organization.name} orgId={orgId}/>;
 const coverage=[commerceReadCoverage(opportunitiesResult),commerceReadCoverage(organizationsResult)];
 if(coverage.includes('unavailable'))return <P6CommerceCockpitUnavailable reason="source" orgId={orgId} header={header}/>;
 const canExport=!exportDecision.error&&exportDecision.data===true;
 return <CommerceExportPolicy orgId={organization.id} allowed={canExport}><P6CommerceCockpit header={header} orgId={orgId} organizationLabel={organization.name}
  opportunities={(opportunitiesResult.data??[]) as unknown as CommercialOpportunityMetric[]}
  organizations={(organizationsResult.data??[]) as unknown as CommercialOrganizationMetric[]}
  truncated={coverage.includes('partial')} historical={opportunitiesResult.readModel==='legacy'}
  canExport={canExport}/></CommerceExportPolicy>;
}
