import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';
import {P6ProcessCenter} from '@/components/p6/P6ProcessCenter';
export default async function ProcessesPage({params}:{params:Promise<{orgId:string}>}){
 const {orgId}=await params;const context=await getUiContext(orgId);
 if(!context)redirect('/login');
 if(!context.allowedModules.includes('documents'))return <P6ModuleDenied orgId={orgId}/>;
 return <P6ProcessCenter orgId={orgId} allowedModules={context.allowedModules}/>;
}
