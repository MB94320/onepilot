import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6WorkspaceHelp} from '@/components/p6/P6WorkspaceHelp';
export default async function Help({params}:{params:Promise<{orgId:string}>}){
 const {orgId}=await params;let context;
 try{context=await getUiContext(orgId);}catch{redirect('/access-denied?code=TENANT_DENIED');}
 if(!context)redirect('/login');return <P6WorkspaceHelp orgId={orgId} allowedModules={context.allowedModules}/>;
}
