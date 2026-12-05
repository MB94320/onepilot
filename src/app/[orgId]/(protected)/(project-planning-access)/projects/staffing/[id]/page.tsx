import {ScopedProjectAbsenceSignal} from '@/components/projects/ScopedProjectAbsenceSignal';
import {projectAbsenceMonth,projectAbsenceMonths,projectAbsenceView,readProjectAbsenceSignal} from '@/lib/projects/projectAbsenceSignal';
import {createClient} from '@/lib/supabase/server';
import {cookies} from 'next/headers';
import {notFound} from 'next/navigation';
import {ScopedProjectStaffing} from '@/components/projects/ScopedProjectStaffing';
import {delegatedStaffingRelativePath} from '@/lib/business/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';

export default async function ProjectStaffingPage({params,searchParams}:{
 params:Promise<{orgId:string;id:string}>;
 searchParams:Promise<{view?:string|string[];month?:string|string[]}>;
}){
 const [{orgId,id},cookieStore]=await Promise.all([params,cookies()]);
 if(!delegatedStaffingRelativePath(id)||cookieStore.has(ROLE_SIMULATION_COOKIE))notFound();
 const context=await getUiContext(orgId).catch(()=>null);
 const tenant=context?.tenants.find(tenant=>tenant.id===orgId||tenant.slug===orgId);
 if(!tenant)notFound();

 const query=await searchParams;
 if(Array.isArray(query.view)&&query.view.includes(projectAbsenceView))notFound();
 if(query.view===projectAbsenceView){
  const months=projectAbsenceMonths();
  const month=projectAbsenceMonth(query.month,months);
  if(!month)return <ScopedProjectAbsenceSignal month={month} months={months} result={{kind:'invalid-period'}}/>;
  const db=await createClient();
  const result=await readProjectAbsenceSignal(
   args=>db.rpc('p6one_project_absence_signal' as never,args as never),tenant.id,id,month,
  );
  return <ScopedProjectAbsenceSignal month={month} months={months} result={result}/>;
 }

 const today=new Date();
 const weekEnd=new Date(today.getTime()+6*86_400_000);
 return <ScopedProjectStaffing organizationId={tenant.id} projectId={id.toLowerCase()}
  from={today.toISOString().slice(0,10)} to={weekEnd.toISOString().slice(0,10)}/>;
}
