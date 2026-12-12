import {avvErrors,type AvvOperation} from './avv.ts';

const fr={
 title:'Dossier AVV · Exigences, risques & compétences', loading:'Chargement du dossier AVV…', unavailable:'Dossier AVV indisponible', retry:'Réessayer',
 readError:'La lecture du dossier a échoué ou son accès n’est pas autorisé.', readOnly:'Dossier en lecture seule. L’écriture exige une autorisation et reste fermée après décision.',
 accessError:'Ce dossier n’est pas accessible dans l’organisation active.',
 continuity:'Les exigences, risques et besoins transmis conservent leurs identifiants dans le projet.',
 needPeriod:{title:'Période prévisionnelle du besoin',start:'Début de charge prévu',end:'Fin de charge prévue',help:'Renseignez les deux dates ou laissez les deux champs vides. Elles décrivent la charge du besoin indépendamment du calendrier commercial.'},
 staffingForecast:{hours:'Charge pondérée (h)',probability:(value:string)=>`Probabilité commerciale ${value}. Calcul par besoin à partir des heures requises.`,
  missingSource:'Les sources de prévision du dossier sont indisponibles.',
  missingProbability:'La probabilité commerciale n’est pas renseignée.',
  closed:'La projection AVV s’applique aux opportunités ouvertes.',
  transferred:'Les besoins transmis se suivent dans le projet.',
  linkedOrder:'Le rapprochement de la commande liée est nécessaire pour confirmer le stade de ces besoins.'},
 create:'Créer',edit:'Modifier',save:'Enregistrer',party:'Ouvrir l’organisation liée',project:'Ouvrir le projet lié',backToOpportunity:'Revenir à l’opportunité',
 openOpportunity:'Ouvrir l’opportunité source',related:'Sources liées au dossier AVV',
 documents:{title:'Devis et commandes liés',quote:'Devis',order:'Commande',type:'Type',status:'Statut',noReference:'Référence indisponible',
  openCosting:'Ouvrir le chiffrage du devis',openOrder:'Ouvrir le rapprochement de la commande',
  unavailable:'Documents liés indisponibles',unavailableDetail:'La lecture des devis et commandes de cette opportunité n’a pas pu être confirmée.',
  empty:'Aucun devis ni commande lié',emptyDetail:'Aucun document accessible dans le périmètre de cette opportunité et de son client.'},
 titleField:'Titre',description:'Description',acceptance:'Critère d’acceptation',source:'Source / preuve',probability:'Probabilité',impact:'Impact',mitigation:'Traitement prévu',reviewDate:'Date de revue',skill:'Compétence',chooseSkill:'Choisir une compétence autorisée',requiredLevel:'Niveau requis',people:'Personnes requises',hours:'Charge requise (h)',justification:'Justification',reason:'Motif',
 reference:'Référence',exposure:'Exposition',requirementList:'Exigences',riskList:'Risques',skillList:'Besoins de compétences',noRequirement:'Aucune exigence enregistrée',noRisk:'Aucun risque enregistré',noSkill:'Aucun besoin de compétence enregistré',
 operation:{SAVE_AVV_REQUIREMENT:'Exigence',SAVE_AVV_RISK:'Risque',SAVE_AVV_SKILL_NEED:'Besoin de compétence'} satisfies Record<AvvOperation,string>,
 add:{SAVE_AVV_REQUIREMENT:'Ajouter une exigence',SAVE_AVV_RISK:'Ajouter un risque',SAVE_AVV_SKILL_NEED:'Ajouter un besoin de compétence'} satisfies Record<AvvOperation,string>,
 saveError:'La sauvegarde a été refusée. Vérifiez les champs et les droits.',
 errors:{AVV_STALE_REVISION:'Cet objet a changé. Rechargez le dossier avant de modifier.',REVIEWED_AVV_IMMUTABLE:'Le dossier AVV a déjà fait l’objet d’une décision et reste en lecture seule.',IMMUTABLE_AVV_ORIGIN:'Le rattachement d’origine AVV ne peut pas être remplacé.'},
};
const en:typeof fr={
 title:'Presales dossier · Requirements, risks & skills', loading:'Loading presales dossier…', unavailable:'Presales dossier unavailable', retry:'Retry',
 readError:'The dossier could not be read or access was denied.', readOnly:'This dossier is read-only. Editing requires permission and closes when a decision is recorded.',
 accessError:'This dossier is unavailable in the active organization.',
 continuity:'Requirements, risks and skills transferred to the project retain their original IDs.',
 needPeriod:{title:'Expected demand period',start:'Planned demand start',end:'Planned demand end',help:'Enter both dates or leave both empty. These dates describe the demand independently of the sales schedule.'},
 staffingForecast:{hours:'Weighted demand (h)',probability:value=>`Sales probability ${value}. Calculated separately from the hours recorded for each need.`,
  missingSource:'Forecast sources for this dossier are unavailable.',
  missingProbability:'The sales probability has not been recorded.',
  closed:'Presales forecasts apply to open opportunities.',
  transferred:'Transferred needs are tracked in the project.',
  linkedOrder:'Reconcile the linked order to verify the current stage of these needs.'},
 create:'Create',edit:'Edit',save:'Save',party:'Open linked organization',project:'Open linked project',backToOpportunity:'Back to opportunity',
 openOpportunity:'Open source opportunity',related:'Sources linked to the presales dossier',
 documents:{title:'Linked quotes and orders',quote:'Quote',order:'Order',type:'Type',status:'Status',noReference:'Reference unavailable',
  openCosting:'Open the quote costing',openOrder:'Open the order reconciliation',
  unavailable:'Linked documents unavailable',unavailableDetail:'The quotes and orders for this opportunity could not be verified.',
  empty:'No linked quotes or orders',emptyDetail:'There are no accessible documents for this opportunity and its customer.'},
 titleField:'Title',description:'Description',acceptance:'Acceptance criterion',source:'Source / evidence',probability:'Likelihood',impact:'Impact',mitigation:'Planned mitigation',reviewDate:'Review date',skill:'Skill',chooseSkill:'Select an available skill',requiredLevel:'Required level',people:'People required',hours:'Required effort (h)',justification:'Justification',reason:'Reason',
 reference:'Reference',exposure:'Exposure',requirementList:'Requirements',riskList:'Risks',skillList:'Skill needs',noRequirement:'No requirement recorded',noRisk:'No risk recorded',noSkill:'No skill need recorded',
 operation:{SAVE_AVV_REQUIREMENT:'Requirement',SAVE_AVV_RISK:'Risk',SAVE_AVV_SKILL_NEED:'Skill need'},
 add:{SAVE_AVV_REQUIREMENT:'Add a requirement',SAVE_AVV_RISK:'Add a risk',SAVE_AVV_SKILL_NEED:'Add a skill need'},
 saveError:'The save was rejected. Check the fields and permissions.',
 errors:{AVV_STALE_REVISION:'This record has changed. Reload the dossier before editing.',REVIEWED_AVV_IMMUTABLE:'A decision has already been recorded. This dossier is read-only.',IMMUTABLE_AVV_ORIGIN:'The original presales link cannot be changed.'},
};

export const avvDossierCopy=(language:string)=>language==='EN'?en:fr;

export function avvDossierSaveMessage(copy:typeof fr,error:unknown){
 if(error instanceof Error){
  const key=(Object.keys(copy.errors) as (keyof typeof copy.errors)[]).find(code=>error.message===code||error.message===avvErrors[code]);
  if(key)return copy.errors[key];
 }
 return copy.saveError;
}
