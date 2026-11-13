# Legacy UI — migration et suppression

## Delta du 09/10/2026 (sans suppression destructive)

| Legacy / usage | Remplacement | Action | État |
|---|---|---|---|
| AVV/Delivery : cadres décoratifs et poids locaux | Tokens diagramme + rôles typographiques partagés | MIGRATE | Capturé light/dark ; 22 segments/seuils conservés |
| Ancien bloc d’aide/Objectif et icône supposée obligatoire | Section commune et icône facultative | MIGRATE | Aide ouverte en Chrome après correction runtime |
| Périmètre permanent du radar Projet | GoldenFilterPanel rétractable | MIGRATE | Observé en Chrome après patch, critères conservés |
| Styles de table uniquement sous main, absents du drawer | Rôles Golden table également dans les portails | MIGRATE | Code/tests PASS ; rendu final drawer RETEST_REQUIRED |
| WBS vide blanc en dark | P6EmptyState | MIGRATE | Code/tests PASS ; rendu final RETEST_REQUIRED |
| Deux cadres autour de la Timeline | Section parente canonique, surface interne non encadrée | MIGRATE | Code/tests PASS ; rendu final RETEST_REQUIRED |
| Headers Home monotones | Ton sémantique facultatif commun + asset officiel compact | MIGRATE | Captures actuelles desktop/tablette/mobile |

Les lignes du 08/10 ci-dessous constituent l’historique. Pagination, neutralité du filtre et workflow déjà corrigés ne sont pas des travaux à recommencer. Les compteurs exhaustifs de legacy/inutilisés/contrôles restent UNKNOWN, pas zéro présumé. Voir `P6ONE_CANONICAL_FREEZE_REPORT_20261009.md`.

08/10/2026. Périmètre : Admin, Commerce, Projet, Projet 360. Inventaire ciblé conservé ; pas de réinventaire de LOT6B ni suppression aveugle de consommateurs hors scope.

| Legacy / usage | Remplacement | Action | État / condition de suppression |
|---|---|---|---|
| `ui/PageHeader` | P6PageHeader | DEPRECATE_TEMPORARILY | Adaptateur ; retirer seulement lorsque tous ses consommateurs sont migrés |
| Moteurs PageHelp / CompactHelp | P6HelpAction + drawer partagé | DEPRECATE_TEMPORARILY | Interfaces de contenu conservées, implémentation visuelle unique ; preuve interactive finale manquante |
| HrChartCard utilisé transversalement | P6ChartCard | MIGRATE | Reexport canonique ; pas de moteur graphique Hr parallèle |
| ProjectChartPanel | P6ChartCard | MIGRATE | Reexport conservé pour compatibilité des imports |
| HrInfo générique | P6Info / P6PropertyGrid | MIGRATE | Commerce/Projet raccordés ; information neutre, non tuile colorée locale |
| GoldenProjectCard | P6EntityCard / P6PropertyGrid | MIGRATE | Adaptateur sans rendu distinct ; imports compatibles |
| P6ViewToggle / ancien switch | P6ViewSwitcher | MIGRATE | Délégation canonique ; vérifier chaque surface |
| StatusCell / PriorityCell | P6RecordStatusBadge / P6SemanticBadge | MIGRATE | Marqueurs fullscreen conservés sur le badge réel ; 26/26 tests après réparation |
| Tabs Organisations / Contacts | P6WorkflowSelector | MIGRATE | Code migré ; revue finale Tiers à compléter |
| Card opportunity / parties / project locale | P6EntityCard | MIGRATE | Code raccordé ; comparaison transverse en attente |
| Pagination Tableau et lot serveur Commerce simultanées | Toolbar/pagination canonique avec contrat serveur conservé | MIGRATE | Écart visible sur la capture Cartes ; unifier sans supprimer la lecture des lots |
| Dépliants secondaires Projet | P6Accordion | MIGRATE | Raccordement filtres avancés/détails ; autres usages à vérifier |
| Hr raw-table class exports | P6DataTable pour listes plates | DEPRECATE_TEMPORARILY | Consommateurs RH/futurs potentiels ; pas de suppression sans preuve d'absence globale |
| Anciennes pages Admin hors routes actuelles | AdminWorkspace / P6DataTable | DEPRECATE_TEMPORARILY | Pas d'import trouvé dans les routes ciblées ; dépendances globales non établies, ne pas annoncer inutilisées |
| GoldenInfo ancien rendu | P6Info | DEPRECATE_TEMPORARILY | Usages hors adaptations ciblées à vérifier avant retrait |
| GoldenControlRow autour du workflow Projet | P6WorkflowSelector seul | MIGRATE | Écart ouvert : supprimer le conteneur redondant, pas le sous-processus |
| Gradient du filtre partagé | GoldenFilterBlock neutralisé | MIGRATE | Écart ouvert dans primitive commune, pas un override par page |
| Couleurs littérales / séries Projet | p6ChartMetrics / p6ChartSeries | MIGRATE | Migration partielle ; plusieurs séries locales subsistent |
| Graduations Courbe en S Projet sans unité | Format métrique partagé + unité source | MIGRATE | Défaut réellement visible dans Chrome Projet 360 ; garder VP/VA/CR et leurs données |
| Taxonomies texte libre / filtres date Projet | Select canonique / P6DateInput | MIGRATE | Ne pas inventer d'enum ni changer le backend ; options issues du modèle existant |

`PROJECT_LEGACY_REMAINS`, `COMMERCE_LEGACY_REMAINS`, `GLOBAL_LEGACY_REMAINS`, `UNUSED_LEGACY_COMPONENTS` : décompte exhaustif non acquis. Aucun de ces compteurs ne vaut implicitement zéro. Les adaptateurs temporaires sans style parallèle ne sont pas un second standard, mais leur suppression dépend d'un graphe de consommateurs réel.

Aucun composant n'a été supprimé sans preuve d'absence de consommateur. Aucun changement de sécurité, données, API, SQL ou workflow métier n'est nécessaire pour les lignes UI ci-dessus.
