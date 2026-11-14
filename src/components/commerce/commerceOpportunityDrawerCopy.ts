const fr={
 title:'Fiche opportunité', loading:'Chargement de l’opportunité…', unavailable:'Opportunité indisponible',
 unavailableDetail:'L’opportunité demandée est indisponible dans ce périmètre.', retry:'Réessayer',
 accessUnavailable:'Cette opportunité n’est pas accessible dans l’organisation active.',
 loadFailed:'La fiche n’a pas pu être chargée. Réessayez ou revenez à la vue d’origine.',
 reference:'Référence', amount:'Montant estimé', probability:'Probabilité', targetDate:'Date cible', description:'Description', missing:'Non renseigné', relatedActions:'Liens autorisés de l’opportunité',
 returnPulse:'Revenir aux sources Pulse',returnForecast:'Revenir aux prévisions',returnCockpit:'Revenir au cockpit',returnDocument:'Revenir au document commercial', returnParty:'Revenir à la fiche du tiers', openOrganization:'Ouvrir l’organisation', openAvv:'Ouvrir le dossier AVV', openProject:'Ouvrir le projet lié',
};

const en:Record<keyof typeof fr,string>={
 title:'Opportunity details', loading:'Loading the opportunity…', unavailable:'Opportunity unavailable',
 unavailableDetail:'The requested opportunity could not be read in this scope.', retry:'Retry',
 accessUnavailable:'This opportunity is unavailable in the active organization.',
 loadFailed:'The details could not be loaded. Retry or return to the source view.',
 reference:'Reference', amount:'Estimated amount', probability:'Probability', targetDate:'Target date', description:'Description', missing:'Not provided', relatedActions:'Authorised opportunity links',
 returnPulse:'Back to Pulse sources',returnForecast:'Return to forecasts',returnCockpit:'Return to cockpit',returnDocument:'Return to the commercial document', returnParty:'Back to the third-party record', openOrganization:'Open organization', openAvv:'Open presales dossier', openProject:'Open linked project',
};

export function getCommerceOpportunityDrawerCopy(language:string):Readonly<typeof fr>{
 return language==='EN'?en:fr;
}
