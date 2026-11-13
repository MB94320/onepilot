import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6BusinessWorkspace} from '@/components/p6/P6BusinessWorkspace';
import {P6ModuleDenied} from '@/components/p6/P6ModuleDenied';

export default async function OrdersPage({ params }: { params: Promise<{ orgId: string }> }) {
  const {orgId}=await params;
  const context=await getUiContext(orgId);
  if(!context)redirect('/login');
  if(!context.allowedModules.includes('commerce'))return <P6ModuleDenied orgId={orgId}/>;
  return <P6BusinessWorkspace orgId={orgId} module="commerce" document={{type:'order'}}/>;
}
