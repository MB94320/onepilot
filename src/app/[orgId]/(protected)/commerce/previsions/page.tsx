import {commerceExportScope} from '@/lib/business/commerceExportAuthority';
import {readCompatibleCommerceCockpit,commerceForecastColumns,commerceReadCoverage} from '@/lib/business/commerceReadCompatibility';
import {resolveScopedCommerceSources} from '@/lib/business/commerceScopedReporting';
import {redirect} from 'next/navigation';
import CommercialForecastPage, { CommercialForecastUnavailable } from '@/components/commerce/CommercialForecastPage';
import {CommerceExportPolicy} from '@/components/commerce/CommerceExportPolicy';
import {createClient} from '@/lib/supabase/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import type {CommercialOpportunityMetric,CommercialOrganizationMetric} from '@/lib/business/commerceMetrics';
export default async function ForecastPage({params}:{params:Promise<{orgId:string}>}) {
 const {orgId}=await params;const context=await getUiContext(orgId);
 if(!context)redirect('/login');
 if(!context.allowedModules.includes('commerce'))return <CommercialForecastUnavailable orgId={orgId} reason="denied"/>;
 const supabase=await createClient();
 const tenant=/^[0-9a-f-]{36}$/i.test(orgId)?await supabase.from('organizations').select('id').eq('id',orgId).maybeSingle():await supabase.from('organizations').select('id').eq('slug',orgId).maybeSingle();
 if(tenant.error||!tenant.data)return <CommercialForecastUnavailable orgId={orgId} reason="tenant"/>;
 const tenantId=tenant.data.id;
 const [rawOpportunities,rawOrganizations,exportDecision]=await Promise.all([
  readCompatibleCommerceCockpit<CommercialOpportunityMetric&{code:string}>(columns=>supabase.from('commercial_opportunities').select(columns,{count:'exact'}).eq('organization_id',tenant.data!.id).neq('status','ARCHIVED').order('created_at',{ascending:false}).limit(500) as unknown as PromiseLike<{data:(CommercialOpportunityMetric&{code:string})[]|null;error:{code?:string;message:string}|null;count:number|null}>,commerceForecastColumns),
  supabase.from('external_organizations').select('id,legal_name,roles,address,status',{count:'exact'}).eq('organization_id',tenant.data.id).neq('status','ARCHIVED').order('legal_name').limit(500),
  supabase.rpc('p6one_authorize' as never,{p_organization_id:tenantId,p_module_key:'commerce',p_permission_key:'EXPORT',...commerceExportScope(tenantId)} as never),
 ]);
 const {opportunities,organizations}=await resolveScopedCommerceSources(
  tenantId, rawOpportunities, {...rawOrganizations,data:rawOrganizations.data as unknown as CommercialOrganizationMetric[]|null},
  ()=>supabase.rpc('p6_business_read' as never,{p_tenant:tenantId,p_module:'commerce-reporting',p_offset:0} as never),
 );
 const coverage=[commerceReadCoverage(opportunities),commerceReadCoverage(organizations)];
 if(coverage.includes('unavailable'))return <CommercialForecastUnavailable orgId={orgId} reason="source"/>;
 const canExport=!exportDecision.error&&exportDecision.data===true;
 return <CommerceExportPolicy orgId={tenantId} allowed={canExport}><CommercialForecastPage orgId={orgId} opportunities={opportunities.data??[]}
   organizations={(organizations.data??[]) as unknown as CommercialOrganizationMetric[]} truncated={coverage.includes('partial')}
   legacy={opportunities.readModel==='legacy'} canExport={canExport}/></CommerceExportPolicy>;
}
