import {redirect} from 'next/navigation';
import {legacyAutomationDestination} from '@/lib/business/assistantPreparationContext';

export default async function LegacyAutomationsPage({params,searchParams}: {
  params: Promise<{orgId: string}>;
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const [{orgId},query]=await Promise.all([params,searchParams]);
  redirect(legacyAutomationDestination(orgId,query,false));
}
