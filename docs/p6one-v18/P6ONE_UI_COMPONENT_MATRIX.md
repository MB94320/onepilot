# Matrice des composants canoniques

Actualisation 09/10/2026 : [matrice de couverture réelle](P6ONE_CANONICAL_FREEZE_VISUAL_MATRIX_20261009.md) et [contrat baseline préparé](P6ONE_CANONICAL_UI_BASELINE_V1.md). Typographie, filtre commun, pagination, workflow, formatters, AVV/Delivery, aide et Home ont été raccordés. Grilles portées, WBS vide sombre et cadre Timeline corrigés après observation, retest visuel encore requis. Le tableau historique suivant ne doit pas rouvrir les points corrigés.

08/10/2026 — `IN_PROGRESS`. « Raccordé » signifie code présent, pas PASS visuel. Pas de nouveau composant dupliqué lorsqu'un équivalent existe.

| Famille | Canonique réel | Admin | Commerce | Projet / Projet 360 | Validation restante |
|---|---|---|---|---|---|
| Header / shell | P6PageShell / P6PageHeader | Baseline conservée | Raccordé | Raccordé | Captures header comparatives après derniers deltas |
| Aide | P6HelpAction / GoldenDrawer | Adaptateurs partagés | Adaptateurs partagés | Adaptateurs partagés | Taille/placement, ouverture, Escape/focus dans les 4 familles |
| Workflow | P6WorkflowSelector | Selon page | Tiers et workspace raccordés | Sélecteur raccordé | Retirer le double conteneur Projet ; vérifier les dimensions et tabs 360 |
| KPI | P6KpiCard | Baseline | Raccordé | Raccordé | Densité / unités / mobile |
| Filtres | P6FilterPanel / GoldenFilterBlock | Partagé | Partagé | Partagé | Neutraliser le rendu ancien restant dans la primitive commune |
| Toolbar / recherche | P6DataTable / P6TableToolbar / P6SearchField | Tables workspace | Tiers, workflow, documents | Listes raccordées | Revue de toutes les routes ; pas de recherche isolée |
| Tableau | P6DataTable / GoldenTable | Workspace canonique | Workspace canonique | Listes plates raccordées | Comparaison réelle, fullscreen sombre ; grilles métier à justifier |
| Vues | P6ViewSwitcher | Selon capacité | Tableau / Cartes / Kanban observés | Délégation commune | Dernier rendu après HMR + mobile |
| Card | P6EntityCard / P6PropertyGrid | Baseline à comparer | Tiers/opportunités raccordés | ProjectCard raccordé | Dimensions/metadata/actions côte à côte |
| Kanban | P6Kanban | N/A selon page | Rendu observé sur dataset existant | Selon capacité | États sémantiques, fullscreen, permissions inchangées |
| Badge | P6SemanticBadge / P6BusinessBadge | Raccordé | Étape canonique | Statut/priorité canoniques | Contraste réel fullscreen sombre ; tests de marqueurs PASS |
| Actions | ActionMenu / P6ActionMenu | Partagé | Partagé | Partagé | Clic, overlay, Escape, focus restore |
| Chart | P6ChartCard | Selon page | Adaptateurs communs | ProjectChartPanel délègue | Couleurs des séries/axes/unités encore à unifier complètement |
| Map | P6WorldChoropleth | N/A selon page | ISO + régions réelles dans le code | Primitive réutilisable | France régionale, légende/gradient/viewport/copie en Chrome |
| Accordions | P6Accordion | Selon page | Processus explicatif | Filtres avancés / détails liés | Clavier / placement sans masquer le métier |
| Form / footer | P6BusinessForm / GoldenForms / P6FormFooter | Baseline | Référence UX | Adaptations ciblées | Taxonomies, unités, voir/modifier, validation et dirty guard |
| Dates formulaire | P6DateInput | Réemploi disponible | Champs workspace/documents | Entity/task/planning raccordés | Locale active et filtres date natifs restant à migrer |
| Drawer | GoldenDrawer canonique | Partagé | Partagé | Formulaires raccordés | Largeurs métier justifiées ; scroll/focus/dirty nested selector |
| Copier / Exporter | ProjectVisualActions / DataExportMenu | Selon capacité | Capacités raccordées | Capacités raccordées | Contenu réellement copié et fichiers inspectés |
| Fullscreen | P6FullscreenSurface / actions partagées | Table | Tables/charts/map/Kanban | Surfaces complexes conservées | Couverture et dimensions utiles des grilles/planning/WBS/RACI |
| Alert / Empty / Timeline / Flow | Primitives et composants spécialisés existants | Non réécrit | Non appauvri | Non appauvri | Revue famille par famille ; absence de divergence non métier |

Les 26 tests ciblés réussis certifient les contrats et calculs testés, pas l'homogénéité de ces 20 familles. La matrice d'adoption finale ne peut être verrouillée avant la recette Chrome complète.

## Convergence 2 novembre — cinq familles, certification réelle en cours

| Famille | Primitives existantes | Acquis bornés | Reste requis | Statut |
|---|---|---|---|---|
| A Navigation/actions | P6PageHeader, ResourceWorkflowSelector, P6Button | Hiérarchie Temps et shell permissionnée acquis | Échantillon de toutes routes, références aux mêmes dimensions | IN_PROGRESS |
| B Formulaires | ResourceFormShell, GoldenFormSection, P6DateInput, P6FormFooter, dirty guard | Ressource13dates FR, création/édition/abandon;390sombre1440clair; Resource360deuxdates | Autres formulaires, champs/validation/focus, comparaison Admin/Commerce/Projet/Qualité | IN_PROGRESS priorité |
| C Tables/matrices | GoldenTable, P6ColumnFilter, matrix editors | Filtre viewport/reset, Skills/Onboarding/Objectifs batch scoped acquis | Exceptions registres, périmètre unique et colonnes/actions | IN_PROGRESS |
| D Graphes/KPI/badges | ResourceWorkloadPlot, ResourceKpiCard, P6SemanticBadge | Plan de charge, unités et phases canoniques scoped acquis | Tous catalogues/rendus, KPI inconnus et couvertures | IN_PROGRESS |
| E Moteurs/interfaces | RPC RH, Money, valuation, ECB adapter | Transactions/permissions et projectionsRH-Projet acquises selon preuves | FX approuvé configuré positif, intégrations restantes | IN_PROGRESS |

Aucune famille globale certifiée par ces seuls sous-tests. Les anciens PASS non invalidés restent acquis.
