import {redirect} from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6WorkspaceHelp} from '@/components/p6/P6WorkspaceHelp';
export default async function Help(){const context=await getUiContext();if(!context)redirect('/login');return <AppShell title="Aide"><P6WorkspaceHelp allowedModules={[]}/></AppShell>;}
