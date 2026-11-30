import {redirect} from 'next/navigation';
import {P6DocumentAutomationWorkspace,P6LegacyAutomationRedirect} from '@/components/platform/P6AssistantWorkspace';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';
import {legacyAutomationDestination} from '@/lib/business/assistantPreparationContext';
import {getUiContext} from '@/lib/server/auth/uiContext';

export default async function AutomationsPage({params,searchParams}: {
  params: Promise<{orgId: string}>;
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const {orgId}=await params;
  const context=await getUiContext(orgId).catch((error: unknown)=>{
    if(error instanceof Error&&error.message==='TENANT_DENIED')redirect('/access-denied?code=TENANT_DENIED');
    throw error;
  });

  if(!context)redirect('/login');
  if(!context.allowedModules.includes('documents'))return <P6ModuleDenied orgId={orgId}/>;
  if(context.allowedModules.includes('ai'))return <P6LegacyAutomationRedirect destination={legacyAutomationDestination(orgId,await searchParams,true)}/>;
  return <P6DocumentAutomationWorkspace key={orgId} orgId={orgId}/>;
}
