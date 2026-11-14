import type {LanguageCode} from '@/config/translations';

const fr={
 readUnavailable:'Lecture du périmètre opérationnel indisponible.',reviewFile:'Dossier à revoir',reviewType:'Revue métier',noGo:'NOGO enregistré — traiter les réserves avant une nouvelle revue',decisionExpected:'Décision attendue',staleReview:'Nouvelle revue requise — snapshot périmé',
  header:{greeting:'Bonjour',operationalEntry:'Votre point d’entrée opérationnel',activeOrganization:'Organisation active',context:'Accueil',founder:'Super administrateur',authorizedScope:'Votre périmètre autorisé',helpWhy:'Reprendre votre travail et identifier les prochaines actions.',helpContains:'Revues autorisées, pages récemment consultées, espaces et échéances réelles.',helpAudience:'L’utilisateur connecté, dans son organisation active et selon ses droits.',helpActions:'Ouvrir un dossier ou un espace. Les actions métier restent dans leur workflow.',helpRelations:'Commerce et Projets fournissent les dossiers ; Pilotage conserve les analyses exécutives.'},
 alertDetail:{risk:(score:number)=>'Score brut enregistré '+score+'/16.',action:'Action non clôturée à examiner.',deliverable:'Livrable non livré après son échéance enregistrée.',riskNext:'Vérifiez le plan de réduction et le risque résiduel.',actionNext:'Confirmez la clôture, le résultat attendu et le responsable.',deliveryNext:'Vérifiez la preuve de livraison ou la replanification.',source:'Registre Qualité du projet',commerceSource:'Registre des opportunités',projectSource:'Portefeuille Projet'},
 coverage:{unavailable:'Certaines informations ne sont pas disponibles. Aucune absence de tâche n’en est déduite.',partial:'Sélection issue des dossiers chargés, pas un inventaire exhaustif. Ouvrez un espace pour consulter son registre complet.',partialSignal:'Lecture partiellement indisponible ; aucune absence de signal n’en est déduite.'},
 common:{open:'Ouvrir',resume:'Reprendre',authorizedSpace:'Espace autorisé',notProvided:'Non renseigné',critical:'Critique',accessibleProject:'Projet accessible',priorityMissing:'Priorité non renseignée'},
 sections:{
  now:{title:'À traiter maintenant',description:'Revues à décider selon vos droits, snapshots à renouveler et audits accessibles à poursuivre.',emptyUnavailable:'Périmètre partiellement indisponible',empty:'Aucune revue ou audit à poursuivre dans les dossiers chargés',emptyDescription:'Consultez les espaces autorisés pour les autres actions métier.'},
  resume:{title:'Reprendre mon activité',description:'Pages réellement consultées sur ce navigateur, propres à votre utilisateur et votre organisation.',empty:'Aucune activité récente enregistrée',emptyDescription:'Les pages consultées après cette mise à jour apparaîtront ici. Aucun historique n’est reconstitué artificiellement.'},
  upcoming:{title:'À venir',description:'Échéances réellement renseignées dans les dossiers chargés.',commercial:'Échéance commerciale',project:'Échéance projet',empty:'Aucune échéance disponible dans ce périmètre',emptyDescription:'Les échéances non renseignées ne sont ni inventées ni extrapolées.'},
  milestones:{title:'Jalons du mois',description:'Jalons Projet accessibles, classés par date prévisionnelle ou planifiée.',unavailable:'Jalons indisponibles',unavailableDescription:'La source ne permet pas de conclure à une absence de jalon.',milestone:'Jalon',empty:'Aucun jalon renseigné pour ce mois',emptyDescription:'Dans les projets accessibles et les sources effectivement chargées.'},
  alerts:{title:'Alertes importantes',description:'Signaux réels des dossiers accessibles, sans KPI exécutif.',review:'À revoir',renewReview:'revue à renouveler',overdue:'Échéance dépassée',overdueOn:'échéance dépassée le',empty:'Aucun signal identifié dans les sources effectivement chargées. Ouvrez les registres métier pour le détail.'},
  history:{title:'Historique récent',description:'Consultations réelles, dans votre contexte actuel.',empty:'Aucune consultation enregistrée.'},
  meetings:{title:'Réunions',description:'Aujourd’hui et cette semaine.',unavailable:'Agenda non disponible dans les sources opérationnelles actuelles. Aucun rendez-vous n’est reconstitué.'},
  shortcuts:{title:'Raccourcis',description:'Accès directs aux dossiers existants.',commerce:'Mes dossiers commerciaux',projects:'Mon portefeuille projet'},
  spaces:{title:'Mes espaces',description:'Raccourcis vers les espaces autorisés.'},
 },
} as const;

const en={
 readUnavailable:'Operational scope is unavailable.',reviewFile:'File to review',reviewType:'Business review',noGo:'NOGO recorded — address reservations before a new review',decisionExpected:'Decision expected',staleReview:'New review required — scope snapshot expired',
  header:{greeting:'Hello',operationalEntry:'Your operational entry point',activeOrganization:'Active organization',context:'Home',founder:'Super administrator',authorizedScope:'Your authorized scope',helpWhy:'Resume your work and identify the next actions.',helpContains:'Authorized reviews, recently visited pages, workspaces, and actual deadlines.',helpAudience:'The signed-in user, within the active organization and according to their permissions.',helpActions:'Open a file or workspace. Business actions remain in their workflow.',helpRelations:'Sales and Projects provide the files; Management retains executive analytics.'},
 alertDetail:{risk:(score:number)=>'Recorded gross score '+score+'/16.',action:'An open action needs review.',deliverable:'The deliverable was not delivered by its recorded due date.',riskNext:'Check the mitigation plan and residual risk.',actionNext:'Confirm closure, expected outcome and owner.',deliveryNext:'Check delivery evidence or rescheduling.',source:'Project Quality register',commerceSource:'Opportunity register',projectSource:'Project portfolio'},
 coverage:{unavailable:'Some information is unavailable. This does not imply that there are no tasks.',partial:'Selection from loaded files, not an exhaustive inventory. Open a workspace to review its complete register.',partialSignal:'Reading is partially unavailable; this does not imply that there are no signals.'},
 common:{open:'Open',resume:'Resume',authorizedSpace:'Authorized workspace',notProvided:'Not provided',critical:'Critical',accessibleProject:'Accessible project',priorityMissing:'Priority not provided'},
 sections:{
  now:{title:'Handle now',description:'Reviews to decide according to your permissions, snapshots to renew, and accessible audits to continue.',emptyUnavailable:'Scope partially unavailable',empty:'No review or audit to continue in loaded files',emptyDescription:'Open authorized workspaces for other business actions.'},
  resume:{title:'Resume my activity',description:'Pages actually visited in this browser, scoped to your user and organization.',empty:'No recent activity recorded',emptyDescription:'Pages visited after this update will appear here. No history is reconstructed artificially.'},
  upcoming:{title:'Upcoming',description:'Deadlines actually recorded in loaded files.',commercial:'Sales deadline',project:'Project deadline',empty:'No deadline available in this scope',emptyDescription:'Missing deadlines are neither invented nor extrapolated.'},
  milestones:{title:'This month’s milestones',description:'Accessible Project milestones, ordered by forecast or planned date.',unavailable:'Milestones unavailable',unavailableDescription:'The source does not support concluding that there are no milestones.',milestone:'Milestone',empty:'No milestone recorded for this month',emptyDescription:'Within accessible projects and sources actually loaded.'},
  alerts:{title:'Important alerts',description:'Actual signals from accessible files, without executive KPIs.',review:'To review',renewReview:'review to renew',overdue:'Overdue',overdueOn:'deadline passed on',empty:'No signal identified in the sources actually loaded. Open business registers for details.'},
  history:{title:'Recent history',description:'Actual visits in your current context.',empty:'No visit recorded.'},
  meetings:{title:'Meetings',description:'Today and this week.',unavailable:'Calendar unavailable in current operational sources. No meeting is reconstructed.'},
  shortcuts:{title:'Shortcuts',description:'Direct access to existing files.',commerce:'My sales files',projects:'My project portfolio'},
  spaces:{title:'My workspaces',description:'Shortcuts to authorized workspaces.'},
 },
} as const;

export function getP6HomeCopy(language:LanguageCode){return language==='EN'?en:fr;}
export function p6HomeLocale(language:LanguageCode){return language==='EN'?'en' as const:'fr' as const;}
export function p6HomeAuditDescription(value:string,language:LanguageCode){
 if(language!=='EN')return value;
 const incomplete=value.match(/(?:Évaluation incomplète · )(\d+)(?: question\(s\) à traiter\.)/);
 if(incomplete)return `Incomplete assessment · ${incomplete[1]} question(s) to address.`;
 if(value.startsWith('Évaluation à préparer'))return 'Assessment to prepare — status not yet calculated.';
 if(value.startsWith('Évaluation à vérifier'))return 'Assessment to verify — findings, actions, and approval remain distinct.';
 return value;
}
export function p6HomeProjectValueLabel(value:unknown,language:LanguageCode){
 if(language!=='EN')return null;
 const key=String(value??'').trim().toLowerCase();
 const labels:Readonly<Record<string,string>>={milestone:'Milestone',delivery:'Delivery',technical:'Technical',planning:'Planning',resources:'Resources',skills:'Skills',commercial:'Sales',contractual:'Contractual',financial:'Financial',supplier:'Supplier',customer:'Customer',security:'Security',organization:'Organization',other:'Other',critical:'Critical',major:'Major',minor:'Minor',required:'Required',important:'Important',nice_to_have:'Nice to have'};
 return labels[key]??String(value||en.common.notProvided);
}
