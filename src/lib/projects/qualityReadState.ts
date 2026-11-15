export type QualityReadLanguage='FR'|'EN';

type QualitySavedRevision=Readonly<{
 id:string;organizationId:string;projectId:string;updatedAt:string;
}>;

const qualityUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readQualitySavedRevision(value:unknown,id:string,projectId:string,previousRevision:unknown):QualitySavedRevision|null{
 if(!value||typeof value!=='object')return null;
 const receipt=value as Record<string,unknown>;
 if(receipt.ok!==true||receipt.id!==id||receipt.projectId!==projectId
  ||typeof receipt.organizationId!=='string'||!qualityUuid.test(receipt.organizationId)
  ||typeof receipt.updatedAt!=='string'||!Number.isFinite(Date.parse(receipt.updatedAt))
  ||receipt.updatedAt===previousRevision)return null;
 return {id,projectId,organizationId:receipt.organizationId,updatedAt:receipt.updatedAt};
}

export function findQualitySavedRevision(revision:QualitySavedRevision,rows:readonly Record<string,unknown>[]){
 const matches=rows.filter(row=>row.id===revision.id&&row.organization_id===revision.organizationId
  &&row.project_id===revision.projectId&&row.updated_at===revision.updatedAt);
 return matches.length===1?matches[0]:null;
}

export const qualitySaveConfirmationCopy={
 FR:{pending:'Confirmation de l’enregistrement',retry:'Vérifier la fiche enregistrée',
  received:'Le reçu est disponible. Vérifiez la révision exacte avant de fermer le brouillon.',
  unconfirmed:'Le serveur n’a pas fourni de reçu exploitable. Consultez le registre avant toute nouvelle tentative.',
  disabled:'La commande a déjà été envoyée.'},
 EN:{pending:'Save confirmation',retry:'Verify the saved record',
  received:'A receipt is available. Verify the exact revision before closing the draft.',
  unconfirmed:'The server returned no usable receipt. Check the register before making another attempt.',
  disabled:'The command has already been sent.'},
} as const;

export function qualityReadErrorCode(status:number,reason:unknown){
 if(typeof reason==='string'&&reason.trim())return reason.trim();
 if(status===401)return 'QUALITY_AUTH_REQUIRED';
 if(status===403)return 'QUALITY_READ_DENIED';
 return `QUALITY_HTTP_${status}`;
}

export function qualityReadUnavailableState(code:string,language:QualityReadLanguage){
 const projection=code.includes('_PROJECTION_');
 const denied=['QUALITY_AUTH_REQUIRED','MFA_REQUIRED','QUALITY_TENANT_DENIED','QUALITY_PROJECT_DENIED','QUALITY_READ_DENIED'].includes(code);
 const authority=code==='QUALITY_AUTHORITY_UNAVAILABLE';
 if(language==='EN')return {
  title:denied?'Quality access not confirmed':projection?'Required Project data unavailable':authority?'Permission decision unavailable':'Quality read unavailable',
  description:denied?'The selected record cannot be read under the current session and permissions.':projection?'The governed Project projection required by Quality could not be confirmed. The record is not shown from cache and no empty result is inferred.':authority?'The server could not confirm the current Quality permission decision. No access is inferred.':'The current Quality record could not be confirmed by the protected read service. No cached record or empty list is substituted.',
  loading:'Checking the record, permissions and linked objects…',retry:'Retry protected read',back:'Back to Quality register',view:'View',edit:'Edit',create:'Create',notice:'The record reference remains in the URL for an explicit retry. Returning to the register does not modify any business data.',
 } as const;
 return {
  title:denied?'Accès Qualité non confirmé':projection?'Données Projet requises indisponibles':authority?'Décision d’autorisation indisponible':'Lecture Qualité indisponible',
  description:denied?'La fiche sélectionnée ne peut pas être lue sous la session et les droits actuels.':projection?'La projection Projet gouvernée requise par Qualité n’a pas pu être confirmée. La fiche n’est pas affichée depuis un cache et aucun résultat vide n’est déduit.':authority?'Le serveur ne peut pas confirmer la décision de droit Qualité actuelle. Aucun accès n’est déduit.':'La fiche Qualité actuelle n’a pas pu être confirmée par le service de lecture protégé. Aucun cache ni liste vide ne la remplace.',
  loading:'Vérification de la fiche, des droits et des objets liés…',retry:'Relancer la lecture protégée',back:'Retour au registre Qualité',view:'Consulter',edit:'Modifier',create:'Créer',notice:'La référence de la fiche reste dans l’URL pour une relance explicite. Le retour au registre ne modifie aucune donnée métier.',
 } as const;
}
