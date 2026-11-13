import type {ReactNode} from 'react';
import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {P6ModuleDenied} from './P6ModuleDenied';
import {P6EmptyState} from './P6Primitives';

/** The sidebar is presentation, never an access boundary. Resolve the same
 * canonical module READ before mounting a module workspace at a direct URL.
 * RPC/RLS, resource permissions and mutation guards remain authoritative.
 * No role, grant, entitlement, tenant or session is changed here. */
export async function P6ModuleBoundary({children,params,moduleKey}:{children:ReactNode;params:Promise<{orgId:string}>;moduleKey:'commerce'|'projects'|'quality'|'finance'|'documents'|'pilotage'}){
 const {orgId}=await params;
 let context:Awaited<ReturnType<typeof getUiContext>>;
 try{context=await getUiContext(orgId);}catch{return <P6EmptyState title="Vérification des accès indisponible" description="Le périmètre autorisé ne peut pas être confirmé. Aucun espace métier n’est affiché. Rechargez la page pour réessayer."/>;}
 if(!context)redirect('/login');
 if(!context.allowedModules.includes(moduleKey))return <P6ModuleDenied orgId={orgId}/>;
 return children;
}
