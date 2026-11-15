import {documentPulseReviewHref,documentPulseSearchHref,documentReviewFromPulseHref} from './documentContextLinks.ts';
import {documentCataloguePath,documentReviewStatuses,normalizeDocumentIdentifier,normalizedDocumentSearchQuery} from './documentReferences.ts';

export function documentVersionPulseHref(orgId:string,query:string,documentId:string,versionId:string) {
 const document=normalizeDocumentIdentifier(documentId),version=normalizeDocumentIdentifier(versionId);
 if(!orgId||!document||!version||!normalizedDocumentSearchQuery(query))return null;
 return `${documentPulseSearchHref(orgId,query,1,document)}&assistant_search_version=${version}`;
}

export function pulseDocumentVersionReturnHref(orgId:string,documentId:string,versionId:string,query:string,page:number) {
 const document=normalizeDocumentIdentifier(documentId),version=normalizeDocumentIdentifier(versionId);
 if(!orgId||!document||!version||!normalizedDocumentSearchQuery(query))return null;
 const catalogue=documentCataloguePath(orgId,document,query,'pulse-search',page);
 return `${catalogue}&${new URLSearchParams({ged_version:version,ged_pulse_version:version})}`;
}

export function documentPulseVersionSearchLink(pulseReturnHref:string|null,search:Pick<URLSearchParams,'getAll'>,documentId:string,verifiedVersionId:string) {
 const document=normalizeDocumentIdentifier(documentId),version=normalizeDocumentIdentifier(verifiedVersionId);
 const [origin,...origins]=search.getAll('ged_pulse_search_document');
 const [opened,...openedIds]=search.getAll('ged_document');
 const [originalVersion,...originalVersions]=search.getAll('ged_pulse_version');
 const [openedVersion,...openedVersions]=search.getAll('ged_version');
 if(!pulseReturnHref||!document||!version||origins.length||openedIds.length||originalVersions.length||openedVersions.length)return null;
 const intent=search.getAll('ged_origin');
 if(intent.length!==1||intent[0]!=='pulse-search'||search.getAll('ged_pulse_review_document').length)return null;
 const previousVersion=normalizeDocumentIdentifier(originalVersion);
 if(normalizeDocumentIdentifier(origin)!==document||normalizeDocumentIdentifier(opened)!==document||
    normalizeDocumentIdentifier(openedVersion)!==version||(originalVersion!==undefined&&!previousVersion))return null;
 return {href:`${pulseReturnHref}&assistant_search_version=${version}`,resume:previousVersion===version};
}

export function documentPulseVersionContinuation(pulseReturnHref:string|null,search:Pick<URLSearchParams,'getAll'>,documentId:string,verifiedVersionId:string) {
 const link=documentPulseVersionSearchLink(pulseReturnHref,search,documentId,verifiedVersionId);
 return link?.resume?link.href:null;
}

type DocumentReviewFilters={query:string;status:string;owner:string};

function documentVersionReviewParams(filters:DocumentReviewFilters,prefix:'ged'|'assistant') {
 const params=new URLSearchParams();
 const query=normalizedDocumentSearchQuery(filters.query);
 const status=documentReviewStatuses.find(value=>value===filters.status);
 if(query)params.set(prefix+'_review_q',query);
 if(status)params.set(prefix+'_review_status',status);
 if(filters.owner==='missing')params.set(prefix+'_review_owner','missing');
 return params;
}

export function documentReviewVersionPulseHref(orgId:string,documentId:string,versionId:string,filters:DocumentReviewFilters) {
 const document=normalizeDocumentIdentifier(documentId),version=normalizeDocumentIdentifier(versionId);
 if(!orgId||!document||!version)return null;
 const context=documentVersionReviewParams(filters,'assistant');
 context.set('assistant_review_version',version);
 return `${documentPulseReviewHref(orgId,document)}&${context}`;
}

export function pulseDocumentReviewVersionReturnHref(orgId:string,documentId:string,versionId:string,filters:DocumentReviewFilters) {
 const document=normalizeDocumentIdentifier(documentId),version=normalizeDocumentIdentifier(versionId);
 if(!orgId||!document||!version)return null;
 const context=documentVersionReviewParams(filters,'ged');
 context.set('ged_version',version);
 return `${documentReviewFromPulseHref(orgId,document)}&${context}`;
}

const fr={
 open:'Consulter cette version dans P6ONE Pulse',source:'Version source confirmée',back:'Retour à la version dans la GED',
 resume:'Revenir à cette version dans P6ONE Pulse',reviewOpen:'Lire cette version dans la revue P6ONE Pulse',backReview:'Retour à la version dans la file de revue',
 metadata:'Seules les métadonnées de cette version ont été confirmées. Le contenu du fichier reste hors de cette lecture.',
 invalid:'La référence de version est invalide ou la fiche source n’est pas accessible.',clear:'Effacer la version demandée',
};
const en:typeof fr={
 open:'Review this version in P6ONE Pulse',source:'Confirmed source version',back:'Back to the version in the document library',
 resume:'Back to this version in P6ONE Pulse',reviewOpen:'Read this version in the P6ONE Pulse review',backReview:'Back to the version in the review queue',
 metadata:'Only this version’s metadata was confirmed. This read does not include file contents.',
 invalid:'The version reference is invalid or the source record is inaccessible.',clear:'Clear the requested version',
};
export const documentVersionPulseCopy=(language:string)=>language==='EN'?en:fr;
