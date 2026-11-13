import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6BusinessWorkspace} from '@/components/p6/P6BusinessWorkspace';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';
export default async function CommerceWorkflow({params,searchParams}:{params:Promise<{orgId:string}>;searchParams:Promise<{section?:string;type?:string;documentId?:string}>}){const {orgId}=await params;const search=await searchParams;const context=await getUiContext(orgId);if(!context)redirect('/login');if(!context.allowedModules.includes('commerce'))return <P6ModuleDenied orgId={orgId}/>;return <P6BusinessWorkspace key={`${search.section??''}:${search.type??''}:${search.documentId??''}`} orgId={orgId} module="commerce"/>;}
