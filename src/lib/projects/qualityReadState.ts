export type QualityReadLanguage='FR'|'EN';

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
