import {documentCataloguePath,normalizeDocumentIdentifier} from './documentReferences.ts';

type Failure='auth'|'denied'|'missing'|'unavailable';
export class DocumentLinkError extends Error {
 readonly reason:Failure;
 constructor(reason:Failure){super(reason);this.reason=reason;}
}

export async function requestDocumentInternalLink(orgId:string,documentId:string,signal:AbortSignal,fetcher:typeof fetch=fetch) {
 const id=normalizeDocumentIdentifier(documentId);
 if(!id)throw new DocumentLinkError('missing');
 signal.throwIfAborted();
 const response=await fetcher(`/api/organizations/${encodeURIComponent(orgId)}/documents/internal-link?${new URLSearchParams({documentId:id})}`,{
  cache:'no-store',credentials:'same-origin',signal,
 });
 if(!response.ok)throw new DocumentLinkError(response.status===401?'auth':response.status===403?'denied':response.status===404?'missing':'unavailable');
 const result=await response.json() as {href?:unknown}|null;
 const expected=documentCataloguePath(orgId,id);
 if(result?.href!==expected)throw new DocumentLinkError('unavailable');
 signal.throwIfAborted();
 return expected;
}

const fr={
 copy:'Copier le lien interne de la fiche',copied:'Lien interne copié.',
 description:'Le destinataire ouvre la fiche avec sa propre session et doit déjà disposer d’un accès GED à cette organisation.',
 scope:'La copie requiert le droit de partage et transmet uniquement l’adresse de la fiche.',
 manual:'Copie automatique indisponible. Sélectionnez le lien pour le copier manuellement.',
 link:'Lien interne vérifié',auth:'Reconnectez-vous pour copier le lien.',denied:'Vous n’êtes pas autorisé à copier ce lien interne.',
 missing:'Cette fiche n’est plus accessible dans le catalogue.',unavailable:'Le lien n’a pas pu être vérifié. Réessayez.',
};
const en:typeof fr={
 copy:'Copy the internal record link',copied:'Internal link copied.',
 description:'Recipients open the record with their own session and must already have document access in this organization.',
 scope:'Copying requires share permission and provides only the record address.',
 manual:'Automatic copy is unavailable. Select the link to copy it manually.',
 link:'Verified internal link',auth:'Sign in again to copy the link.',denied:'You do not have permission to copy this internal link.',
 missing:'This record is no longer accessible in the catalogue.',unavailable:'The link could not be verified. Try again.',
};
export const documentSharingCopy=(language:string)=>language==='EN'?en:fr;
