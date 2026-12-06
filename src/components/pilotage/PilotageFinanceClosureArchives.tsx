import 'server-only';
import {PilotageFinanceClosureArchiveList} from './PilotageFinanceClosureArchiveList';

import {financeAuthoritySubmodules} from '@/lib/finance/authorization';
import {closureArchiveScope,parseClosureArchive} from '@/lib/finance/closureArchive';
import {requireOrganizationAccess} from '@/lib/server/authorization/requireOrganizationAccess';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';

export async function PilotageFinanceClosureArchives({reference}:{reference:string}){
 const context=await getUiContext(reference).catch(()=>null);
 const tenant=context?.tenants.find(row=>row.id===reference||row.slug===reference);
 if(!context||!tenant||!['pilotage','finance','documents'].every(module=>context.allowedModules.includes(module)))return null;
 const auth=await Promise.all([
  requireOrganizationAccess({orgId:tenant.id,module:'pilotage',submodule:'Rapports',action:'view',authorizeMembershipRoles:false}),
  requireOrganizationAccess({orgId:tenant.id,module:'finance',submodule:financeAuthoritySubmodules.margins,action:'view',authorizeMembershipRoles:false}),
  requireOrganizationAccess({orgId:tenant.id,module:'documents',submodule:'catalogue',action:'view',authorizeMembershipRoles:false}),
 ]).catch(()=>null);
 if(!auth)return null;
 const db=await createClient();
 const result=await db.rpc('p6one_finance_closure_report_archive_index' as never,{p_tenant:tenant.id} as never);
 if(result.error||!Array.isArray(result.data)||result.data.length>20)return null;
 const rows=result.data.flatMap((row:unknown)=>{
  if(!row||typeof row!=='object'||Array.isArray(row))return [];
  const {kind,periodStart:period,revision,language,...ids}=row as Record<string,unknown>;
  const scope=closureArchiveScope({kind,period,revision,language});
  if(!scope)return [];
  try{
   const archive=parseClosureArchive({...ids,revision,status:'archived'},scope,tenant.id);
   return archive.status==='archived'?[{scope,archive}]:[];
  }catch{return [];}
 });
 if(!rows.length)return null;
 return <PilotageFinanceClosureArchiveList reference={reference} rows={rows} canViewPulse={context.allowedModules.includes('ai')}/>;
}
