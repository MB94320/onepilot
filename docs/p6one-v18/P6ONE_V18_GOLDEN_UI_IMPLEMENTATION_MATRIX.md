# P6ONE V18 — Golden UI & Interaction — matrice d’implémentation

Date du package : 2026-10-08. Exécution locale uniquement ; aucune mutation Supabase distante.

## Inventaire ciblé et décision

| Pattern | Primitive retenue | Décision | Admin | Commerce | Projets | Ressources | Qualité | Finance | Documents | Pilotage |
|---|---|---|---|---|---|---|---|---|---|---|
| Header + actions + aide | `P6PageHeader` / `GoldenHeader` | REUSE + alignement aide | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| KPI primaires | `P6KpiCard`, `P6KpiGroup`, `GoldenKpi` | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Valeur + unité | `P6MetricValue`, `formatP6Metric` | CREATE, absent | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Date/nombre/devise | `formatP6Date`, `formatP6Number`, `formatP6Currency`, `formatP6Percent` | CREATE, absent | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Workflow métier | `P6WorkflowSelector` (alias de compatibilité `P6LocalSectionSelect`) | REFACTOR | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Vues d’un dataset | `P6ViewSwitcher` | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Table | `P6DataTable` + `GoldenTable` | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Cards | `P6DataTable.renderCard` + `GoldenProjectCard` | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Kanban | `P6Kanban` | REFACTOR sémantique | N/A | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Badges | `P6StatusBadge` / `P6SemanticBadge` / registres | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Actions 0/1/2+ | `P6ActionMenu` / moteur `ActionMenu` | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Filtres | `P6FilterBar`, `P6ColumnFilter` | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Fullscreen utile | `P6FullscreenSurface`, `ProjectVisualActions` | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Carte mondiale et régionale | `P6WorldChoropleth` + adaptateur Commerce | CREATE, carte France legacy supprimée | N/A | IMPLEMENTED (Monde → continent → pays → région France) | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | N/A | READY_TO_REUSE |
| Formulaire/dirty state | `P6BusinessForm`, `GoldenFormActions` | REUSE | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Version approuvée | contrats de versioning métier existants | REUSE, aucune règle modifiée | IMPLEMENTED | IMPLEMENTED | IMPLEMENTED | FUTURE | FUTURE | FUTURE | FUTURE | FUTURE |

## Écarts initiaux Admin / Commerce / Projets

| Domaine | Écart observé | Correction du package |
|---|---|---|
| Admin | Aide rendue sous la navigation au lieu de l’action du header ; date locale codée dans la page | Aide injectée dans `P6PageHeader`, date via formatter central |
| Commerce | Header/tutoriel legacy, formatters locaux, carte France hexagonale et inférence de région par ville | Header et aide réunis, formatter central, workflow selector, carte mondiale ISO sans inférence |
| Projets | Profondeur métier Golden déjà mature mais formatters et nom de sélecteur locaux | Raccordement aux formatters partagés et à `P6WorkflowSelector`, capacités métier inchangées |

## Invariants

- Même dataset pour Tableau, Cartes et Kanban ; le sélecteur de vue n’est pas une navigation métier.
- Une date stockée n’est jamais réécrite par le formatter.
- Une valeur absente reste « Non renseigné »/« Non disponible », jamais zéro implicite.
- Monde → Continent → Pays utilise ISO 3166 ; le niveau Région France utilise les codes administratifs explicites. Aucun rapprochement par nom de ville et aucun appel cartographique externe.
- Les mutations restent protégées par les autorisations serveur existantes ; le package ne modifie ni RBAC, ni RLS, ni entitlement, ni Gate Engine.
- `VISIBLE_BUT_INERT = 0` reste un gate navigateur, pas une inférence de test statique.

## Registre de réemploi des modules futurs

| Module futur | État | Primitives obligatoires | Règle |
|---|---|---|---|
| Ressources | READY_TO_REUSE | Header, KPI, formatters, table, cards, filtres, formulaires, aide, fullscreen | Consommer les primitives communes lors de LOT6C ; aucune variante locale. |
| RH | READY_TO_REUSE | Header, table, forms, dates, unités, badges, aide | Préserver la confidentialité métier ; ne pas dupliquer la couche d’interaction. |
| Compétences | READY_TO_REUSE | Table, cards, matrice/fullscreen, badges, workflow | Sous-domaine Ressources en V1 ; mêmes formats et actions Golden. |
| Qualité | READY_TO_REUSE | Table, Kanban si pertinent, badges, alertes, actions, aide | Les états métier restent canoniques ; la couleur ne porte pas seule le statut. |
| Risques | READY_TO_REUSE | Table, cards, matrice, carte si donnée ISO, alertes | Réutiliser ACTION, DOCUMENT et RISK ; aucun registre UI parallèle. |
| Finance | READY_TO_REUSE | Currency/percent formatters, table, charts, versioning, fullscreen | Valeurs numériques internes ; unités et devises toujours visibles. |
| Documents | READY_TO_REUSE | Table, cards, actions, versioning, aide | Ne pas remplacer la persistance, la classification ou les droits documentaires. |
| Pilotage | READY_TO_REUSE | KPI, charts, world map, filtres, fullscreen | Les KPI utilisent définitions, unités, périodes et sources canoniques. |
| P6ONE AI | FUTURE | Header, cards, actions, alerts, aide, forms | Aucune variante de shell ; capacités IA et permissions à contractualiser séparément. |
