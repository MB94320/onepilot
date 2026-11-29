export function projectResourceSourceState(input: {selected: boolean; loading: boolean; failed: boolean; warning?: string | null; available: boolean; separatePeriodTotals?: boolean}, english=false) {
  const text=(fr:string,en:string)=>english?en:fr;
  if (!input.selected) return {
    status:'scope',
    title:text('Sélectionnez un projet','Select a project'),
    description:text('La capacité et la disponibilité se lisent sur la population d’un seul projet.','Capacity and availability use the resources of one project.'),
  } as const;
  if (input.loading) return {
    status:'loading',
    title:text('Lecture des sources Ressources','Reading resource sources'),
    description:text('Chargement des contrats, calendriers, engagements et Temps approuvés.','Loading contracts, calendars, commitments and approved time.'),
  } as const;
  if (input.failed || input.warning || !input.available) {
    const description=input.warning==='RESOURCE_READ_DENIED'
      ?text('Les droits courants ne permettent pas de lire les mesures Ressources. Aucun accès supplémentaire n’est présumé.','Your current permissions do not allow access to resource measures.')
      :input.warning==='RESOURCE_HORIZON_UNAVAILABLE'
       ?text('L’horizon daté du projet est insuffisant. Aucun calendrier ni période n’est inventé.','The project has no confirmed date range for this calculation.')
       :input.warning==='RESOURCE_CAPACITY_ABSENCES_UNAVAILABLE'
        ?input.separatePeriodTotals
          ?text('Le graphique détaillé du projet ne peut pas être calculé sur tout son horizon. Les totaux de la période sélectionnée sont vérifiés séparément dans Capacité Staffing.','The detailed chart cannot be calculated across the full project timeline. Staffing capacity reports separately verified totals for the selected period.')
          :text('La source des absences approuvées est indisponible. La capacité nette et les alertes qui en dépendent ne sont pas calculables.','The approved absence source is unavailable. Net capacity and related alerts cannot be calculated.')
        :text('Une source canonique requise est inaccessible ou incompatible. Cela ne signifie pas une absence de charge ou de capacité ; aucune valeur zéro n’est déduite.','A required source is inaccessible or incompatible. Workload and capacity could not be confirmed.');
    return {status:'unavailable',title:input.separatePeriodTotals
      ?text('Graphique détaillé indisponible','Detailed chart unavailable')
      :text('Projection Ressources indisponible','Resource projection unavailable'),description} as const;
  }
  return {status:'ready',title:'',description:''} as const;
}
