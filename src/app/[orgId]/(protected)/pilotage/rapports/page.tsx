import PilotageModulePage from '@/components/pilotage/PilotageModulePage';
import {PilotageFinanceClosureArchives} from '@/components/pilotage/PilotageFinanceClosureArchives';

export default async function ReportsPage({params,searchParams}:{params:Promise<{orgId:string}>;
 searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
 const [{orgId},query]=await Promise.all([params,searchParams]);
 return <>
  <PilotageModulePage params={params} mode="reports" />
  {!query.pilotage_project&&<PilotageFinanceClosureArchives reference={orgId}/>}
 </>;
}
