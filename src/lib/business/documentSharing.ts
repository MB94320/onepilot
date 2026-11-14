import {documentCataloguePath,normalizeDocumentIdentifier} from './documentReferences.ts';

type Failure='auth'|'denied'|'missing'|'unavailable';
export class DocumentLinkError extends Error {
 readonly reason:Failure;
 constructor(reason:Failure){super(reason);this.reason=reason;}
}

export function documentInternalShareHref(orgId:string,documentId:string,versionId?:string) {
 const record=documentCataloguePath(orgId,documentId);
 return versionId?`${record}&${new URLSearchParams({ged_version:versionId})}`:record;
}

export async function requestDocumentInternalLink(orgId:string,target:string|{documentId:string;versionId:string},signal:AbortSignal,fetcher:typeof fetch=fetch) {
 const documentId=typeof target==='string'?target:target.documentId;
 const versionId=typeof target==='string'?undefined:target.versionId;
 const id=normalizeDocumentIdentifier(documentId);
 const version=normalizeDocumentIdentifier(versionId);
 if(!id||(versionId!==undefined&&!version))throw new DocumentLinkError('missing');
 signal.throwIfAborted();
 const query=new URLSearchParams({documentId:id});
 if(version)query.set('versionId',version);
 const response=await fetcher(`/api/organizations/${encodeURIComponent(orgId)}/documents/internal-link?${query}`,{
  cache:'no-store',credentials:'same-origin',signal,
 });
 if(!response.ok)throw new DocumentLinkError(response.status===401?'auth':response.status===403?'denied':response.status===404?'missing':'unavailable');
 const result=await response.json() as {href?:unknown}|null;
 const expected=documentInternalShareHref(orgId,id,version??undefined);
 if(result?.href!==expected)throw new DocumentLinkError('unavailable');
 signal.throwIfAborted();
 return expected;
}

const fr={
 copy:'Copier le lien interne de la fiche',copied:'Lien interne copié.',
 copyVersion:'Copier le lien interne de cette version',
 versionDescription:'Le destinataire ouvre cette version avec sa propre session et doit déjà disposer d’un accès GED à cette organisation.',
 versionScope:'La copie requiert le droit de partage et transmet uniquement l’adresse de la version.',
 versionMissing:'Cette version n’est plus accessible pour cette fiche.',
 description:'Le destinataire ouvre la fiche avec sa propre session et doit déjà disposer d’un accès GED à cette organisation.',
 scope:'La copie requiert le droit de partage et transmet uniquement l’adresse de la fiche.',
 manual:'Copie automatique indisponible. Sélectionnez le lien pour le copier manuellement.',
 link:'Lien interne vérifié',auth:'Reconnectez-vous pour copier le lien.',denied:'Vous n’êtes pas autorisé à copier ce lien interne.',
 missing:'Cette fiche n’est plus accessible dans le catalogue.',unavailable:'Le lien n’a pas pu être vérifié. Réessayez.',
};
const en:typeof fr={
 copy:'Copy the internal record link',copied:'Internal link copied.',
 copyVersion:'Copy the internal link to this version',
 versionDescription:'Recipients open this version with their own session and must already have document access in this organization.',
 versionScope:'Copying requires share permission and provides only the version address.',
 versionMissing:'This version is no longer accessible for this record.',
 description:'Recipients open the record with their own session and must already have document access in this organization.',
 scope:'Copying requires share permission and provides only the record address.',
 manual:'Automatic copy is unavailable. Select the link to copy it manually.',
 link:'Verified internal link',auth:'Sign in again to copy the link.',denied:'You do not have permission to copy this internal link.',
 missing:'This record is no longer accessible in the catalogue.',unavailable:'The link could not be verified. Try again.',
};
export const documentSharingCopy=(language:string)=>language==='EN'?en:fr;
