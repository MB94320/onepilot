import {documentPulseSearchHref} from './documentContextLinks.ts';
import {documentCataloguePath,normalizeDocumentIdentifier,normalizedDocumentSearchQuery} from './documentReferences.ts';

export function documentVersionPulseHref(orgId:string,query:string,documentId:string,versionId:string) {
 const document=normalizeDocumentIdentifier(documentId),version=normalizeDocumentIdentifier(versionId);
 if(!orgId||!document||!version||!normalizedDocumentSearchQuery(query))return null;
 return `${documentPulseSearchHref(orgId,query,1,document)}&assistant_search_version=${version}`;
}

export function pulseDocumentVersionReturnHref(orgId:string,documentId:string,versionId:string,query:string,page:number) {
 const document=normalizeDocumentIdentifier(documentId),version=normalizeDocumentIdentifier(versionId);
 if(!orgId||!document||!version||!normalizedDocumentSearchQuery(query))return null;
 const catalogue=documentCataloguePath(orgId,document,query,'pulse-search',page);
 return `${catalogue}&ged_version=${version}`;
}

const fr={
 open:'Consulter cette version dans P6ONE Pulse',source:'Version source confirmée',back:'Retour à la version dans la GED',
 metadata:'Seules les métadonnées de cette version ont été confirmées. Le contenu du fichier reste hors de cette lecture.',
 invalid:'La référence de version est invalide ou la fiche source n’est pas accessible.',clear:'Effacer la version demandée',
};
const en:typeof fr={
 open:'Review this version in P6ONE Pulse',source:'Confirmed source version',back:'Back to the version in the document library',
 metadata:'Only this version’s metadata was confirmed. This read does not include file contents.',
 invalid:'The version reference is invalid or the source record is inaccessible.',clear:'Clear the requested version',
};
export const documentVersionPulseCopy=(language:string)=>language==='EN'?en:fr;
