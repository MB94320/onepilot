import {redirect} from 'next/navigation';
import {requireOrganizationAccess,OrganizationAuthorizationError,type OrganizationAccessRequest} from '@/lib/server/authorization/requireOrganizationAccess';
import {P6EmptyState} from './P6Primitives';

/** Both legacy detail routes keep edit authorization before rendering any data. */
export async function P6CommerceDetailGuard({request,children}:{request:OrganizationAccessRequest;children:React.ReactNode}){
 try{await requireOrganizationAccess(request);}
 catch(error){
  if(error instanceof OrganizationAuthorizationError&&error.code==='NO_SESSION')redirect('/login');
  const code=error instanceof OrganizationAuthorizationError?error.code:'AUTHORIZATION_BACKEND_ERROR';
  // Render the refusal inside the protected shell instead of a streamed nested
  // redirect, which can leave App Router's denied navigation in a render loop.
  return <P6EmptyState title="Accès refusé" description={`Le droit de modification et le périmètre de cette organisation sont requis. Aucune donnée du dossier n’est affichée. Code : ${code}.`}/>;
 }
 return children;
}
