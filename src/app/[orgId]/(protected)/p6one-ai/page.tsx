import {redirect} from 'next/navigation';
import {P6AiProviders} from '@/components/platform/P6AiProviders';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';
import {P6AssistantWorkspace} from '@/components/platform/P6AssistantWorkspace';
import {getUiContext} from '@/lib/server/auth/uiContext';

export default async function P6OneAiPage({params,searchParams}: {params: Promise<{orgId: string}>;searchParams:Promise<{ai_area?:string|string[]}>}) {
  const {orgId} = await params;
  const context = await getUiContext(orgId).catch((error: unknown) => {
    if (error instanceof Error && error.message === 'TENANT_DENIED') {
      redirect('/access-denied?code=TENANT_DENIED');
    }
    throw error;
  });

  if (!context) redirect('/login');
  if (!context.allowedModules.includes('ai') || !context.allowedModules.includes('documents')) {
    if (context.canAdmin && (await searchParams).ai_area === "providers") return <P6AiProviders key={orgId} orgId={orgId}/>;
    return <P6ModuleDenied orgId={orgId} />;
  }

  return <P6AssistantWorkspace key={orgId} params={params} />;
}
