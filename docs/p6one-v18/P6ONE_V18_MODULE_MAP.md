# P6ONE SaaS V18 — Module map et inventaire fonctionnel

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

## Convention

Chaque sous-capacité ci-dessous désigne un contrat cible, pas une nouvelle fonction activée. KEEP/ENRICH réutilisent l’existant ; MERGE demande une migration/adaptation contrôlée, jamais une fusion implicite. MISSING est une lacune à traiter dans le lot indiqué. Tous les domaines réutilisent les objets/kpi/icônes/couleurs communs.

## Commerce — LOT6B

Mission : convertir l’engagement commercial en exécution traçable. Personas : dirigeant, commercial, chargé d’affaires, acheteur, PM, finance ; permissions/scopes métier, pas nouveaux rôles globaux.
Navigation locale : Tiers & contacts, Opportunités, Offres, Commandes & contrats, Prévisions.
Sources vérifiées : external_organizations, contacts, commercial_opportunities, commercial_documents ; CommerceEntityPage, ThirdPartiesPage/Workspace, CommercialForecastPage. Legacy offres/commandes/project_clients ont encore des détails/FK à préserver.
Sous-capacités :

| Capacité | Existant / décision |
|---|---|
| Prospects, clients, fournisseurs, prestataires | KEEP rôles ThirdParty ; MERGE alias legacy par liens explicites |
| Contacts, coordonnées, rattachements | KEEP contacts ; ENRICH interlocuteurs multiples |
| Lead acquisition/qualification | MISSING contrat Lead distinct d’Opportunity |
| Opportunité, étapes, probabilité, valeur, clôture | KEEP ; ENRICH historique étapes et preuves |
| Go/No-Go et revue d’offre | ENRICH préserver fiches legacy, approbations auditées |
| Fiche technique, PTF, devis, versions | MERGE commercial_documents + détails existants, pas perte métier |
| Commande, lignes, accusé/checklist | MERGE détails commande/lignes ; traçabilité contrat |
| Contrat, clauses, jalons et avenants | ENRICH versions et liens ; aucun document dupliqué |
| Transformation en projet et revue de lancement | KEEP source_id/source_reference/opportunity_id ; ENRICH intégrité du lien |
| Prévision commerciale, pondération, pipeline | KEEP forecast ; ENRICH cohorte et date de snapshot |
| Client/fournisseur satisfaction et performance | MOVE vues vers objets Quality partagés |
| Rapports/export et modèles | ENRICH formats réels uniquement ; Project360 contrat |

KPI : WinRate, Conversion, PipelineCoverage, SalesCycle, DSO (source future). Visuels Funnel, pipeline Kanban (états/WIP), forecast, Pareto pertes. Tables tiers/contact/opportunité/devis/commande/contrat ; cartes résumé. Actions créer/qualifier/changer étape/valider/transformer/archiver selon contrats existants et autorisation. Alertes échéance offre/relance/contrat non relié. Aide explique source, étape, probabilité, résultat, effets. IA contextuelle synthèse opportunité/rédaction prévue LOT11, absente tant que non livrée.
Crosslinks : tiers→projets/finance ; contrat→projet ; Document/Action/Risk uniques. Entitlements : module.commerce + fonctionnalités fines LOT5 + IAM ; pas de nouvelle promesse Solo.

## Projets / PMO — LOT6B

Mission : piloter engagement, baseline, exécution, qualité et coût. Personas : PMO, directeur projet, chef projet, manager, membre/externe selon affectation.
Navigation locale : Portefeuille, Planning, Performance, Projet détaillé 360.
Sources : project_projects, project_programs, project_portfolios, project_work_packages, project_tasks, project_dependencies, project_baselines, project_milestones, project_deliverables, project_staffing_assignments ; ProjectGanttBoard/WbsBoard/PertBoard/TimelineBoard/RiskMatrix/ChartPanel/PilotagePage existants.
Sous-capacités :

| Capacité | Décision |
|---|---|
| Portfolio/programmes/projets et gouvernance | KEEP ; ENRICH drilldown source/version |
| Objectifs, sponsor, PM, client, source commerciale | KEEP ; MERGE project_clients vers ThirdParty avec FK contrôlée |
| Lots, work packages, WBS, activités | KEEP architecture existante ; WBS projection non nouvelle table |
| Planning baseline/réel/prévision, dépendances, jalons | KEEP ; ENRICH calendrier, échelle, contraintes |
| Gantt, WBS, PERT, critical path | KEEP meilleurs patterns ; ENRICH calcul CPM complet FS/SS/FF/SF et calendrier |
| Livrables, acceptation, first time right | KEEP ; ENRICH due date référence figée pour OTD/DoD |
| Actions/décisions | KEEP project_actions ; Task ≠ Action |
| Risques/opportunités et plans de traitement | KEEP project_risks partagé avec Qualité |
| Staffing/charge/capacité/temps | MERGE lecture RH canonique ; garder allocations lot/tâche |
| Budget, EVM, coûts/prévisions/marge | KEEP périodes ; ENRICH lineage sans double comptage |
| COPIL, revues, documents, historique | ENRICH templates + liens Document |
| Export360 multi-chapitres | MISSING assemblage autorisé, conserver exports existants |

KPI OTD/OQD/DoD/SPI/CPI/EAC/ETC/EV/PV/AC/marge/charge. Visuels Gantt/WBS/PERT/S-curve/riskmatrix/Waterfall/timeline. Actions baseline approuvée, dépendance, mise à jour avancement, validation livrable, staffing, revue, export autorisé. Alertes chemin critique, retard ouvré, dépassement, couverture source. Aide définit baseline, EVM, OTD/OQD/DoD ; IA COPIL contextualisée future. Entitlement module.projects + niveau de fonctions ; IAM reste distinct. Liens Commerce/RH/Qualité/Finance/Documents par IDs.

## Ressources / RH — LOT6C

Mission : une personne/ressource, son cycle de vie, sa capacité et son activité. Personas RH, manager, salarié, prestataire, PM, finance autorisée.
Navigation : Annuaire, Cycle RH, Compétences, Staffing, Temps & absences.
Sources : hr_employees/contracts/onboarding_plans/review_cycles/review_items/work_schedules/holiday_calendars/holidays/absence_requests/time_activity_entries ; HrDirectory/OnboardingPage/TimeActivitiesPage/OperationalModulePage/TalentModulePage.

| Capacité | Décision / gap |
|---|---|
| Ressource interne/externe/sous-traitant/prestataire | KEEP hr_employees ; ENRICH vocabulaire et employer/client relation |
| Identité compte ↔ ressource | KEEP rattachement contrôlé LOT3 ; pas match par nom |
| Contrat, salaire/coût employeur/CJM/TJM | KEEP champs ; ENRICH projection confidentielle et dates d’effet |
| Onboarding pré-arrivée, pièces, accès, formation | KEEP checklist_items ; ENRICH étapes manager semaine/mois |
| Entretien annuel et professionnel | KEEP review_type distinct ; ENRICH preuves/suivi |
| Période d’essai début/fin/renouvellement/décision | KEEP dates/renewable ; ENRICH historique et justification |
| Préavis/départ/offboarding/passation/retrait accès | MISSING checklist ; notice_duration seul insuffisant |
| Calendrier/pays/région/temps de travail | KEEP données RH ; ENRICH adaptateur BusinessCalendar |
| Absences/solde/validation | KEEP ; ENRICH impact capacité explicite |
| Staffing, charge, capacité, bench | MERGE projections RH et allocations Projet, pas seconde ressource |
| Temps prévu/réel/projet/lot/activité/type/validation | KEEP hr_time_activity_entries ; MERGE détail project_time_entries |
| Coût temps validé + dépenses | ENRICH lineage vers Finance sans double comptage |
| Contrats, pièces sensibles et archivage métier | KEEP droits/classification ; suppression physique legacy hors lot |

KPI Capacity/Load/Utilization/Bench/SkillCoverage, progression onboarding, échéances probation/interviews. Visuels capacity/load heatmap, timeline, calendrier, matrice skills, annuaire/table/cards. Alertes document/formation/contrat/certification/essai expirant et surcharge. Actions manager validation, RH décision, rattachement, affectation, approbation ; coûts ne suivent pas les seuls droits de lecture annuaire. Aide précise heures productives, capacité nette, coût chargé. IA RH assistée future, jamais décision automatique d’emploi. Liens Projet/Finance/Document/Action.

## Compétences — sous-architecture Ressources, LOT6C

Mission : comparer compétences prouvées aux besoins. Personas RH, manager, PM, resource self selon droits.
Source cible hr_skill_catalog ; legacy hr_skills/hr_skill_domains subsiste avec FK à mapper, HrTalentModulePage à réutiliser. Pas de suppression/fusion aveugle.
Capacités : familles/domaines (MERGE terminologie technique, UI Compétences), niveaux/configurations (ENRICH échelle versionnée), profil current/target (KEEP), validation/evidence/date (ENRICH), certifications/expiry (ENRICH), besoins projet/lot/affectation (ENRICH), gap/plan formation (ENRICH), synthèse couverture (ENRICH).
Table catalogue, matrice ressource×skill avec valeur/inconnu/target, radar selon échelle versionnée. KPI SkillCoverage, gap par besoin, certifications à échéance. Actions proposer/valider niveau/joindre preuve/planifier action formation si backend réel. Pas d’inférence compétence par nom ni CV sans validation. Crosslinks Resource/Assignment/Project/Document/Action. module.resources + permissions RH/skills ; champs sensibles filtrés serveur.

## Qualité / risques — LOT6C

Mission : preuves, prévention, conformité et amélioration continue. Personas responsable qualité, auditeur, manager, PM, owner, client/fournisseur selon partage.
Sources : project_risks, project_audits, project_audit_responses, project_nonconformities, project_actions, project_satisfaction_surveys ; AuditComplianceBoard/ChecklistPanel, ProjectAuditArrow, RiskMatrix, radar existants.

| Capacité | Décision |
|---|---|
| Risque/opportunité, probabilité/impact/résiduel | KEEP project_risks commun |
| Référentiels ISO9001/EN9100, extension ISO27001 | ENRICH version/chapitre/requirement ; aucun claim certification |
| Audit/checklist/evidence/constat/conformité | KEEP matrice/flèche/radar ; ENRICH liens requisitoires |
| NCR, plainte client, dérogation | KEEP NCR ; MISSING plainte/dérogation structurées |
| RCA FiveWhy, 8D, Ishikawa | KEEP five_whys/eight_d ; ENRICH Ishikawa configurable |
| CAPA containment/corrective/preventive/effectiveness | KEEP actions/champs ; ENRICH séparation et preuves |
| Satisfaction client cinq axes | KEEP V1 customer_listening/planning/technical_skills/monitoring/risk_management ; ENRICH configuration versionnée |
| Performance fournisseur OTD/OQD/NCR/CAPA/coût/réactivité | ENRICH scorecard même sources, pas nouvel OTD local |
| Pareto des causes | MISSING composant production ; algorithme partagé LOT6A prêt |
| Synthèse conformité, clôture et historique | KEEP audit métier ; distinct du journal sécurité immutable |

KPI OTD/OQD/DoD, NCRRate, CAPAAging, AuditScore, CustomerSatisfaction, SupplierScore. Visuels riskmatrix/auditmatrix/arrow/radar/Pareto/FiveWhy/Ishikawa. Actions audit/constat/NCR/action/validation/clôture avec preuve et efficacité, aucune auto-fermeture. Alertes nonconformité critique/échéance/audit incomplet. Aide distingue risque/NC/cause/action et normes versionnées. Entitlements fins quality.score/* LOT5 + IAM, pas de contournement par module seul.

## Finance — LOT6D

Mission : cohérence budget → coûts → revenu → facturation → cash. Personas chef projet, contrôleur, finance, dirigeant ; pas accès salaire indiscriminé.
Sources : project_baselines/project_financial_periods, hr_time_activity_entries/hr_employee_contracts, finance_expense_items/reports ; FinanceOperationsPage. Period aggregates ≠ atomic invoice/cash ledger.

| Capacité | Décision |
|---|---|
| Budget/baseline/réalisé/engagé/prévision/ETC/EAC | KEEP périodes/baseline ; ENRICH engagés et source lineage |
| PV/EV/AC/SPI/CPI | KEEP EVM ; ENRICH snapshot/méthode/coverage |
| Coûts RH/achats/frais/overhead | ENRICH idempotent imputation et ventilation sans doublon |
| Revenus/production, marge brute/opérationnelle/nette | ENRICH règles de reconnaissance ; net indisponible sans charges/fiscalité |
| Événement facturable, facture, échéance | MISSING ledger canonique ; conserver invoice_* period lecture sans prétendre facture |
| Encaissement/partiel/aging/DSO | MISSING liaison cash→invoice, DSO live Non disponible |
| Conditions30/45/60/90/custom | KEEP project_clients.default_payment_terms_days ; ENRICH contrat/base de calcul |
| Notes de frais, TVA, justificatifs, approvals/reimbursement | KEEP finance expense modèle |
| PTD/YTD/MTD/custom et multi-devises | ENRICH périodes explicites ; pas somme EUR+USD sans taux/source |
| Cash forecast et reporting | ENRICH sources horodatées et couverture |

KPI financiers communs, waterfall variance, ScurveEVM, courbe cash/aging, pareto coûts. Actions validation frais/budget/export selon backend ; pas faux paiement. Alertes coût>budget, facture échue (quand ledger disponible), justificatif manquant. Aide distingue revenu/facturé/encaissé et DSO/InvoiceLag. Pas de MRR/ARR/churn financier inventé sans Stripe.

## Documents — LOT6D

Mission : une version fiable, classifiée, reliée aux objets. Sources platform_document_catalog + document_versions (FK parent à valider avant généralisation), Storage existant, DocumentToolsPage ; evidence_url = lien, pas nouvelle copie de document.
Navigation : Bibliothèque, Modèles, Versions & droits.
Capacités : metadata/recherche/liens (ENRICH), versions et filiation (ENRICH), classification/permissions/share (KEEP+ENRICH), templates typés (ENRICH), instances générées/PDFpage/total (MISSING contrats), numérotation atomique (ENRICH serveur), preview/download existants (KEEP), exportCSVExcelPDFPPT selon moteur réel (ENRICH), expiry/archive retention (ENRICH), audit et historique (KEEP).
Table/card bibliothèques, versiontimeline, templates/previewdrawer ; pas télécharger contenu privé sans serveur. KPI versions/publications/échéances avec sources réelles, pas nouveaux pourcentages décoratifs. Actions view/version/generate/share/export uniquement si disponibilité et autorisation. Liens tous modules. Aide classification/version/template/instance et format disponible. module.documents + scope/document rights.

## Pilotage — LOT6D

Mission : décider sur des agrégats traçables, pas recoder les formules. Personas dirigeant, PMO, manager, finance/quality autorisés.
Sources/visuels : PilotageModulePage, ProjectPilotagePage et projections des sept modules.
Navigation : Synthèse, Performance, Alertes, Rapports.
Capacités : portefeuille/PMO (KEEP), synthèse commerciale (ENRICH), délais/qualité/EVM (KEEP+ENRICH registre), capacité/skills (ENRICH), finance/marge/cash (ENRICH sources requises), reporting exécutif (ENRICH), gouvernance/actions/décisions (ENRICH), comparaisons/benchmarks/périodes (ENRICH), choropleth national/régional (MISSING géométrie/cohortes), alerts/recommendations (MISSING règle/version/source), exportCOPIL/PPT/360 (MISSING assemblage).
Maximum4KPIs principaux ; tendances/scorecards/heatmaps/S-curve/Pareto/radar/choro selon question réelle. Tous agrégats incluent tenant/période/asOf/sourceVersion/coverage. Drilldown même filtre et droits, source inconnue = indisponible. Aucun bouton drilldown sans route valide. AI globale/contextuelle futureLOT11.

## Help / recherche / support transverses

HelpRegistry sept modules seedé ; GlossaryRegistry42termes FR/EN/ES. Les adaptations métier de chaque page seront réalisées LOT6B–D, puis cohérenceLOT6E. GlobalSearch est un contrat serveur, pas un moteur ajouté. Support contact@p6one.com non confirmé, sendEnabled=false ; catégories + texte libre seulement en contrat. Vidéos15min/Academy sont roadmap, pas liens morts.



## V7 — Repérage du sous-lot RH sans déplacement de fichiers

| Route / responsabilité | Page et composants | Services / tables / RPC | Autorité / preuves |
|---|---|---|---|
| /[orgId]/rh/absences | HrAbsencesPage, HrCanonicalAbsenceForm, ResourceFormShell | hr_absence_request_overview ; p6one_hr_decide_absence, calculate_hr_absence_amount | ResourceDomainLayout + autorité serveur indépendante ; preuve V7 du brouillon de décision, sans soumission |
| /[orgId]/rh/architecture | page.tsx, ResourceReferenceEditor, resourceReferences.ts | Référentiels hr_* existants ; IDs et updated_at conservés | READ/WRITE canoniques, concurrence optimistic lock ; preuves V7 traduction/date/catégorie |
| /[orgId]/rh/onboarding | HrOnboardingForm, matrice existante | Services et transactions Onboarding existants | Preuves métier antérieures conservées ; brouillon invalide V7 contrôlé |
| /[orgId]/rh/charge | ResourceStaffingAssignments / Needs, charge canonique | project_staffing_assignments / needs ; aucune copie RH du projet | V6 cadre/dates/abandon observés ; pas de nouvelle écriture métier |
| Champs de date et sorties volontaires | P6DateInput, P6FormDraftContext, P6WorkflowSelector | Aucun service métier ni stockage | Scope de validité partagé ; non lié à AuthGuard |

Dette ciblée : monolithes Temps et Architecture ; requêtes et JSX encore mêlés ; messages techniques résiduels ; vérification de tous les consommateurs Golden ouverte. Extraire une responsabilité seulement lors d’un delta couvert ; aucune migration massive de dossiers ni renommage ONEPILOT.

