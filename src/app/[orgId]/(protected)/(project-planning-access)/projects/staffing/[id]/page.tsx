import {cookies} from 'next/headers';
import {notFound} from 'next/navigation';
import {ScopedProjectStaffing} from '@/components/projects/ScopedProjectStaffing';
import {delegatedStaffingRelativePath} from '@/lib/business/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';

export default async function ProjectStaffingPage({params,searchParams}:{
 params:Promise<{orgId:string;id:string}>;
 searchParams:Promise<{from?:string|string[];to?:string|string[]}>;
}){
 const [{orgId,id},query,cookieStore]=await Promise.all([params,searchParams,cookies()]);
 if(!delegatedStaffingRelativePath(id)||cookieStore.has(ROLE_SIMULATION_COOKIE))notFound();
 const context=await getUiContext(orgId).catch(()=>null);
 const tenant=context?.tenants.find(tenant=>tenant.id===orgId||tenant.slug===orgId);
 if(!tenant)notFound();

 const today=new Date();
 const weekEnd=new Date(today.getTime()+6*86_400_000);
 const explicitPeriod=query.from!==undefined||query.to!==undefined;
 const from=explicitPeriod?(typeof query.from==='string'?query.from:''):today.toISOString().slice(0,10);
 const to=explicitPeriod?(typeof query.to==='string'?query.to:''):weekEnd.toISOString().slice(0,10);
 return <ScopedProjectStaffing organizationId={tenant.id} projectId={id.toLowerCase()} from={from} to={to}/>;
}
