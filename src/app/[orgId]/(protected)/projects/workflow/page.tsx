import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {P6BusinessWorkspace} from '@/components/p6/P6BusinessWorkspace';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';

export default async function ProjectWorkflow({params}:{params:Promise<{orgId:string}>}){
 const {orgId}=await params;
 const context=await getUiContext(orgId);
 if(!context)redirect('/login');
 const tenant=context.tenants.find(({id,slug})=>id===orgId||slug===orgId);
 if(!tenant||!context.allowedModules.includes('projects'))return <P6ModuleDenied orgId={orgId}/>;
 let canExport=false;
 try{
  const db=await createClient();
  const decision=await db.rpc('p6one_authorize' as never,{
   p_organization_id:tenant.id,p_module_key:'projects',p_permission_key:'EXPORT',
  } as never);
  canExport=!decision.error&&decision.data===true;
 }catch{/* The independent read route remains available. */}
 return <P6BusinessWorkspace orgId={orgId} module="projects" canExport={canExport}/>;
}
