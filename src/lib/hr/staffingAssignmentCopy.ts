const fr={
 openTime:'Voir les pointages de l’affectation',
 title:'Affectations canoniques',description:'Projet, ressource, fonction, période et engagement. La charge affectée est distincte du temps réalisé.',
 register:'Registre des affectations',exportLegend:'La copie et l’export nécessitent l’autorisation EXPORT Ressources.',
 create:'Nouvelle affectation',view:'Détail de l’affectation',edit:'Modifier l’affectation',save:'Enregistrer l’affectation',
 formDescription:'Ressource, projet, fonction et charge engagée sur une période.',
 candidateUnavailable:'Le candidat ou la période du besoin n’a pas pu être vérifié pour cette affectation.',clearCandidate:'Fermer la préparation candidat',backToCandidates:'Revenir aux candidats',
 resource:'Ressource',project:'Projet',role:'Fonction',need:'Besoin de staffing lié',start:'Début',end:'Fin',hours:'Charge affectée (h)',percent:'Allocation (%)',status:'Statut',reason:'Motif / justification',
 requestedRole:'Fonction demandée par le besoin',useRequestedRole:'Reprendre la fonction demandée',requestedRoleUnavailable:'La fonction demandée n’est plus disponible. Sélectionnez une fonction active avant d’enregistrer.',roleUnavailable:'La fonction choisie est indisponible. Sélectionnez une fonction active.',
 chooseResource:'Sélectionner une ressource',chooseProject:'Sélectionner un projet',chooseRole:'Sélectionner une fonction canonique',inactive:'Inactive',
 unknown:'Non renseigné',resourceUnavailable:'Ressource non accessible',projectUnavailable:'Projet non accessible',unlinked:'Sans besoin lié',needUnavailable:'Besoin lié indisponible',
 writeRequired:'L’autorisation d’écriture Ressources est requise.',loading:'Chargement des références d’affectation.',referencesUnavailable:'Les affectations ou leurs références ne sont pas toutes accessibles. Filtrez par ressource ou réessayez.',
 scopeUnavailable:'Ce besoin de staffing est indisponible pour le projet sélectionné.',scopeClosed:'Seuls les besoins ouverts ou partiellement couverts acceptent une nouvelle affectation.',
 scopeLabel:'Besoin de staffing',returnToNeed:'Revenir au besoin de staffing',openNeed:'Ouvrir le besoin lié',openCapacity:'Voir les ressources et la capacité',clearNeed:'Retirer le filtre de besoin',
 openAssignedCapacity:'Consulter la capacité sur la période affectée',saved:'Affectation enregistrée.',
 receiptPending:'Le registre actuel n’a pas pu relire cette affectation. Essayez de l’ouvrir dans sa période enregistrée.',receiptOpen:'Ouvrir l’affectation enregistrée',
 resultUncertain:'L’enregistrement n’a pas pu être confirmé. Relancez la même saisie pour vérifier la tentative avant tout nouvel enregistrement.',
 restoreAttempt:'Rétablissez les valeurs de la tentative précédente et enregistrez pour vérifier son résultat.',
 editUnconfirmed:'La modification reste à confirmer. Relisez l’affectation avant de soumettre une nouvelle modification.',verifyEdit:'Relire l’affectation',
 filteredPeriod:'Période des affectations',invalidPeriod:'Période des affectations invalide',invalidPeriodDescription:'Sélectionnez une période valide ou revenez au registre sans filtre de dates.',clearPeriod:'Retirer le filtre de période',
 recordUnavailable:'Affectation de staffing indisponible',recordUnavailableDescription:'La fiche demandée est indisponible dans le périmètre actuel.',back:'Revenir au registre',
 empty:'Aucune affectation accessible',emptyNeed:'Aucune affectation accessible pour ce besoin',emptyDescription:'Le registre ne contient aucune affectation dans ce périmètre.',
 required:'Sélectionnez la ressource, le projet et la fonction.',wrongProject:'Le besoin lié n’appartient pas au projet sélectionné.',dates:'Renseignez une période valide.',quantity:'Renseignez la charge et l’allocation avec des valeurs positives ou nulles.',reasonRequired:'Renseignez le motif de l’affectation.',unchanged:'Aucune modification à enregistrer.',
 needPeriod:'Période du besoin',useNeedDates:'Reprendre les dates du besoin',needPeriodMismatch:'Les dates de l’affectation doivent rester dans la période du besoin lié.',needNotOngoing:'Le statut du besoin lié ne permet plus cette affectation.',
 duplicate:'Une affectation identique existe déjà.',denied:'Votre autorisation ne permet pas cette affectation.',stale:'Cette affectation a changé depuis son ouverture. Fermez la fiche et rechargez le registre.',saveFailed:'La sauvegarde a été refusée. Vérifiez les références, le contrat, la période et vos droits.',
 validationRequired:'La confirmation, l’activation ou une allocation supérieure à 100 % exige le droit de validation Ressources.',
 validationUnavailable:'Le droit de validation Ressources ne peut pas être confirmé. Actualisez vos droits ou demandez une validation.',
 statuses:{proposed:'Proposée',planned:'Planifiée',confirmed:'Confirmée',active:'Active',completed:'Terminée',cancelled:'Annulée'},
 errors:{RH_ASSIGNMENT_NEED_PERIOD_DENIED:'Le besoin lié ou sa période ne permet plus cette affectation. Vérifiez les références actualisées.',RH_STAFFING_PERIOD_INVALID:'Renseignez une période valide de 3 660 jours au maximum.',RH_ASSIGNMENT_OUTSIDE_CONTRACT:'La période dépasse le contrat applicable de la ressource.',RH_RESOURCE_INELIGIBLE_FOR_ASSIGNMENT:'La ressource est inactive ou hors de sa période de disponibilité.',RH_STAFFING_VALIDATION_REQUIRED:'Cette confirmation ou surcharge nécessite l’autorisation de validation Ressources.',RH_ASSIGNMENT_ROLE_DENIED:'La fonction n’est pas accessible dans cette organisation.'},
};

const en:typeof fr={
 openTime:'View time entries for this assignment',
 title:'Staffing assignments',description:'Project, resource, role, dates and commitment. Assigned hours are separate from time worked.',
 register:'Assignment register',exportLegend:'Copying and exporting require the Resources EXPORT permission.',
 create:'New assignment',view:'Assignment details',edit:'Edit assignment',save:'Save assignment',
 formDescription:'Resource, project, role and committed hours for a period.',
 candidateUnavailable:'The candidate or staffing window could not be verified for this assignment.',clearCandidate:'Close candidate preparation',backToCandidates:'Back to candidates',
 resource:'Resource',project:'Project',role:'Role',need:'Linked staffing need',start:'Start',end:'End',hours:'Assigned hours (h)',percent:'Allocation (%)',status:'Status',reason:'Reason / justification',
 requestedRole:'Role requested by the staffing need',useRequestedRole:'Use the requested role',requestedRoleUnavailable:'The requested role is unavailable. Select an active role before saving.',roleUnavailable:'The selected role is unavailable. Select an active role.',
 chooseResource:'Select a resource',chooseProject:'Select a project',chooseRole:'Select an available role',inactive:'Inactive',
 unknown:'Not provided',resourceUnavailable:'Resource unavailable',projectUnavailable:'Project unavailable',unlinked:'No linked need',needUnavailable:'Linked need unavailable',
 writeRequired:'The Resources write permission is required.',loading:'Loading assignment references.',referencesUnavailable:'Assignments or their references could not all be read. Filter by resource or try again.',
 scopeUnavailable:'This staffing need is unavailable for the selected project.',scopeClosed:'Assignments can be added to open or partially staffed needs.',
 scopeLabel:'Staffing need',returnToNeed:'Return to staffing need',openNeed:'Open linked staffing need',openCapacity:'View resources and capacity',clearNeed:'Clear need filter',
 openAssignedCapacity:'View capacity for the assignment period',saved:'Assignment saved.',
 receiptPending:'The current register could not reload this assignment. Try opening it in its saved date range.',receiptOpen:'Open the saved assignment',
 resultUncertain:'The save could not be confirmed. Retry with the same values to check the previous attempt before saving again.',
 restoreAttempt:'Restore the values from the previous attempt and save to check its result.',
 editUnconfirmed:'The edit has not been confirmed. Read the assignment again before submitting another change.',verifyEdit:'Read the assignment again',
 filteredPeriod:'Assignment period',invalidPeriod:'Invalid assignment period',invalidPeriodDescription:'Select a valid period or return to the register without a date filter.',clearPeriod:'Clear period filter',
 recordUnavailable:'Staffing assignment unavailable',recordUnavailableDescription:'The requested record is unavailable in the current scope.',back:'Back to the register',
 empty:'No accessible assignments',emptyNeed:'No accessible assignments for this need',emptyDescription:'The register contains no assignments in this scope.',
 required:'Select the resource, project and role.',wrongProject:'The linked staffing need does not belong to the selected project.',dates:'Enter valid dates.',quantity:'Enter non-negative hours and allocation.',reasonRequired:'Enter the reason for the assignment.',unchanged:'No changes to save.',
 needPeriod:'Staffing need period',useNeedDates:'Use the staffing need dates',needPeriodMismatch:'The assignment dates must fall within the linked staffing need period.',needNotOngoing:'The linked staffing need status no longer permits this assignment.',
 duplicate:'An identical assignment already exists.',denied:'You do not have permission for this assignment.',stale:'This assignment changed after it was opened. Close it and refresh the register.',saveFailed:'The assignment could not be saved. Check the references, contract, dates and permissions.',
 validationRequired:'Confirming, activating or allocating more than 100% requires the Resources validation permission.',
 validationUnavailable:'The Resources validation permission could not be confirmed. Refresh your permissions or request validation.',
 statuses:{proposed:'Proposed',planned:'Planned',confirmed:'Confirmed',active:'Active',completed:'Completed',cancelled:'Cancelled'},
 errors:{RH_ASSIGNMENT_NEED_PERIOD_DENIED:'The linked staffing need or its period no longer permits this assignment. Review the refreshed references.',RH_STAFFING_PERIOD_INVALID:'Enter a valid period of at most 3,660 days.',RH_ASSIGNMENT_OUTSIDE_CONTRACT:'The dates are outside the resource’s applicable contract.',RH_RESOURCE_INELIGIBLE_FOR_ASSIGNMENT:'The resource is inactive or outside their availability period.',RH_STAFFING_VALIDATION_REQUIRED:'Confirming this assignment or exceeding capacity requires the Resources validation permission.',RH_ASSIGNMENT_ROLE_DENIED:'The role is unavailable in this organization.'},
};

export const staffingAssignmentCopy=(language:string)=>language==='EN'?en:fr;

export function staffingAssignmentError(copy:typeof fr,error:{message:string;code?:string}){
 if(Object.hasOwn(copy.errors,error.message))return copy.errors[error.message as keyof typeof copy.errors];
 if(error.code==='23505')return copy.duplicate;
 if(error.code==='42501')return copy.denied;
 return copy.saveFailed;
}
