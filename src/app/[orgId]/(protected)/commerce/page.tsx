import {commerceExportScope} from '@/lib/business/commerceExportAuthority';
import {readCompatibleCommerceCockpit,commerceReadCoverage} from '@/lib/business/commerceReadCompatibility';
import {resolveScopedCommerceSources} from '@/lib/business/commerceScopedReporting';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6CommerceCockpit,P6CommerceCockpitUnavailable} from '@/components/p6/P6CommerceCockpit';
import {P6CommerceCockpitHeader} from '@/components/p6/P6CommerceCockpitHeader';
import {CommerceExportPolicy} from '@/components/commerce/CommerceExportPolicy';
import {commerceRecordId} from '@/lib/business/commerceContinuity';
import type {CommercialContactLabel,CommercialOpportunityMetric,CommercialOrganizationMetric} from '@/lib/business/commerceMetrics';
export default async function CommerceOverviewPage({params}:{params:Promise<{orgId:string}>}) {
 const {orgId}=await params;const context=await getUiContext(orgId);
 if(!context)redirect('/login');
 if(!context.allowedModules.includes('commerce'))return <P6CommerceCockpitUnavailable reason="denied" orgId={orgId}/>;
 const supabase=await createClient();
 const organizationResult=/^[0-9a-f-]{36}$/i.test(orgId)?await supabase.from('organizations').select('id,name').eq('id',orgId).maybeSingle():await supabase.from('organizations').select('id,name').eq('slug',orgId).maybeSingle();
 if(organizationResult.error||!organizationResult.data)return <P6CommerceCockpitUnavailable reason="organization" orgId={orgId}/>;
 const organization=organizationResult.data;
 const [rawOpportunities,rawOrganizations,exportDecision]=await Promise.all([
  readCompatibleCommerceCockpit<CommercialOpportunityMetric>(columns=>supabase.from("commercial_opportunities").select(columns,{count:'exact'}).eq('organization_id',organization.id).neq('status','ARCHIVED').order('created_at',{ascending:false}).limit(500) as unknown as PromiseLike<{data:CommercialOpportunityMetric[]|null;error:{code?:string;message:string}|null;count:number|null}>),
  supabase.from("external_organizations").select('id,legal_name,roles,address,status',{count:'exact'}).eq('organization_id',organization.id).neq('status','ARCHIVED').order('legal_name').limit(500),
  supabase.rpc('p6one_authorize' as never,{p_organization_id:organization.id,p_module_key:'commerce',p_permission_key:'EXPORT',...commerceExportScope(organization.id)} as never),
 ]);
 const {opportunities:opportunitiesResult,organizations:organizationsResult}=await resolveScopedCommerceSources(
  organization.id, rawOpportunities, {...rawOrganizations,data:rawOrganizations.data as unknown as CommercialOrganizationMetric[]|null},
  ()=>supabase.rpc('p6_business_read' as never,{p_tenant:organization.id,p_module:'commerce-reporting',p_offset:0} as never),
 );
 const header=<P6CommerceCockpitHeader organisation={organization.name} orgId={orgId}/>;
 const coverage=[commerceReadCoverage(opportunitiesResult),commerceReadCoverage(organizationsResult)];
 if(coverage.includes('unavailable'))return <P6CommerceCockpitUnavailable reason="source" orgId={orgId} header={header}/>;
 const canExport=!exportDecision.error&&exportDecision.data===true;
 const opportunities=opportunitiesResult.data??[];
 const contactIds=[...new Set(opportunities.flatMap(row=>{
  const id=commerceRecordId(row.contact_id);
  return id?[id]:[];
 }))];
 const contactReads=[];
 for(let start=0;start<contactIds.length;start+=50){
  contactReads.push(supabase.from('contacts' as never).select('id,external_organization_id,display_name')
   .eq('organization_id',organization.id).neq('status','ARCHIVED').in('id',contactIds.slice(start,start+50)));
 }
 const contacts=(await Promise.all(contactReads)).flatMap(result=>result.error?[]:(result.data as unknown as CommercialContactLabel[]|null)??[]);
 return <CommerceExportPolicy orgId={organization.id} allowed={canExport}><P6CommerceCockpit header={header} orgId={orgId} organizationLabel={organization.name}
  opportunities={opportunities} contacts={contacts}
  organizations={(organizationsResult.data??[]) as unknown as CommercialOrganizationMetric[]}
  truncated={coverage.includes('partial')} historical={opportunitiesResult.readModel==='legacy'}
  canExport={canExport}/></CommerceExportPolicy>;
}
