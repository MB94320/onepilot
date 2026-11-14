import { redirect } from "next/navigation";
import {financeDocumentLibraryHref} from '@/lib/finance/documentNavigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';

export default async function LegacyFinanceDocumentsPage({ params,searchParams }: {
 params: Promise<{ orgId: string }>;
 searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const { orgId } = await params;
  const [search,context]=await Promise.all([searchParams,getUiContext(orgId)]);
  if(!context)redirect('/login');
  const tenant=context.tenants.find(({id,slug})=>id===orgId||slug===orgId);
  if(!tenant||!context.allowedModules.includes('finance'))return <P6ModuleDenied orgId={orgId}/>;
  redirect(financeDocumentLibraryHref(orgId,search));
}
