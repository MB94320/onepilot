import {P6LegacyAutomationRedirect} from '@/components/platform/P6AssistantWorkspace';
import {legacyAutomationDestination} from '@/lib/business/assistantPreparationContext';

export default async function LegacyAutomationsPage({params,searchParams}: {
  params: Promise<{orgId: string}>;
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const [{orgId},query]=await Promise.all([params,searchParams]);
  return <P6LegacyAutomationRedirect destination={legacyAutomationDestination(orgId,query,false)}/>;
}
