const fr={
 title:'Fiche opportunité', loading:'Chargement de l’opportunité…', unavailable:'Opportunité indisponible',
 unavailableDetail:'L’opportunité demandée est indisponible dans ce périmètre.', retry:'Réessayer',
 reference:'Référence', description:'Description', missing:'Non renseigné', relatedActions:'Liens autorisés de l’opportunité',
 returnForecast:'Revenir aux prévisions',returnCockpit:'Revenir au cockpit', openOrganization:'Ouvrir l’organisation', openAvv:'Ouvrir le dossier AVV', openProject:'Ouvrir le projet lié',
};

const en:Record<keyof typeof fr,string>={
 title:'Opportunity details', loading:'Loading the opportunity…', unavailable:'Opportunity unavailable',
 unavailableDetail:'The requested opportunity could not be read in this scope.', retry:'Retry',
 reference:'Reference', description:'Description', missing:'Not provided', relatedActions:'Authorised opportunity links',
 returnForecast:'Return to forecasts',returnCockpit:'Return to cockpit', openOrganization:'Open organization', openAvv:'Open presales dossier', openProject:'Open linked project',
};

export function getCommerceOpportunityDrawerCopy(language:string):Readonly<typeof fr>{
 return language==='EN'?en:fr;
}
