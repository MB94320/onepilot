# Matrice visuelle — couverture réelle, 09/10/2026

`PASS` signifie preuve actuelle observée pour le point indiqué, pas réussite automatique du module entier. `PARTIAL` / `NOT_VERIFIED` ne sont pas des PASS. Les aliases de routes ne multiplient pas les preuves d’un même composant. Captures pré-correction et captures tronquées ne certifient pas le nouveau rendu.

| PAGE / FAMILLE | TYPOGRAPHY | BUTTONS | CARDS/KPI/WIDGETS | TABLES | FILTERS | FORMS/DRAWERS | CHARTS | SURFACE | DARK | LIGHT | RESPONSIVE |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Admin référence utilisateurs | PASS mesuré | PASS référence | N/A dans ce dataset | PASS 600/400 | PASS référence | REUSE, non refait | N/A | PASS | PASS | REUSE | PARTIAL |
| Commerce Cockpit | PASS | PASS | PASS compacts | Analyse acquise | PASS rétractable | Aide ouverte PASS | PASS rendu observé | PASS | REUSE | PASS | PARTIAL |
| Commerce Tiers organisations/contacts | PASS | PASS | PASS | PASS | PASS | Drawer acquis ; save distant NOT_VERIFIED | N/A | PASS | REUSE | REUSE | Preuves mobile/tablette acquises |
| Commerce Opportunités / AVV | PASS 600/400 | PASS | REUSE Cards/Kanban | PASS | PASS | REUSE ; save distant NOT_VERIFIED | Selon sous-vue | PASS | PASS actuel | PASS actuel | PARTIAL |
| Commerce Offres / devis | PASS | PASS | N/A liste | PASS après chargement | PASS | PARTIAL | N/A | PASS | REUSE | PASS | PARTIAL |
| Commerce Commandes / contrats | PASS | PASS | N/A liste | PASS après chargement | PASS | PARTIAL | N/A | PASS | REUSE | PASS | PARTIAL |
| Commerce Prévisions | PASS | PASS | PASS compacts | PASS dates/unités | PASS | N/A | REUSE | PASS | REUSE | PASS | PARTIAL |
| Projet portefeuille | PASS mesuré | PASS | REUSE Cards | PASS | PASS | PARTIAL | Analyse acquise | PASS | REUSE | REUSE | PARTIAL |
| Projet Cockpit / overview | PASS | PASS | PASS | PASS P6DataTable | PASS | Aide partagée | PASS séries communes | PASS | REUSE | REUSE | PARTIAL |
| Projet Planning / Gantt | PASS | PASS observé | PASS compacts | Grille vide observée | PASS | Pas de tâche à modifier | N/A | WBS vide CORRIGÉ, RETEST_REQUIRED | RETEST_REQUIRED | NOT_VERIFIED | NOT_VERIFIED |
| Projet Timeline | PASS | PASS observé | PASS card | N/A | PASS | N/A | Chronologie conservée | Cadre redondant CORRIGÉ, RETEST_REQUIRED | RETEST_REQUIRED | NOT_VERIFIED | NOT_VERIFIED |
| Projet Performance | PASS | PASS observé | PASS card | Selon vue | PASS | N/A | Analyses à compléter | PASS observé | PASS observé | NOT_VERIFIED | NOT_VERIFIED |
| Projet Exécution / revues | PASS 600/400 | PASS | Selon vue | PASS | PASS | PARTIAL | N/A | PASS | PASS observé | NOT_VERIFIED | NOT_VERIFIED |
| Projet détail / Projet360 cockpit | PASS | PASS | PASS | PASS observé | PASS | PARTIAL | VP/VA/CR conservées | PASS | REUSE | PASS actuel | PARTIAL |
| Projet360 Qualité / risks/actions/deliverables aliases | PASS | PASS | PASS | PASS | PASS | PARTIAL | AVV/Delivery PASS 22 segments | PASS | PASS actuel | PASS actuel | PARTIAL |
| Projet360 Compétences / resources alias | PASS | PASS | État vide observé | État vide observé | PASS rétractable actuel | Grille portée CORRIGÉE, RETEST_REQUIRED | Radar vide, pas de donnée inventée | RETEST_REQUIRED drawer | NOT_VERIFIED | PASS panneau ; drawer à retester | NOT_VERIFIED |
| Projet360 WBS / architecture alias | PASS | Selon capacité | Vide observé | Selon représentation | N/A | N/A sans tâche | Géométries non prouvées avec données | CORRIGÉ, RETEST_REQUIRED | RETEST_REQUIRED | NOT_VERIFIED | NOT_VERIFIED |
| Projet360 Finance | PASS unités | PASS observé | PASS propriétés | Selon données | PASS | PARTIAL | Observé ; QA intégrale hors viewport à compléter | PASS visible | PARTIAL | PARTIAL | NOT_VERIFIED |
| Projet360 Historique / access aliases | PASS raccordé | PASS | Empty commun | Vide réel observé | PASS | N/A sans grant | N/A | PASS visible | PARTIAL | NOT_VERIFIED | NOT_VERIFIED |
| Projet Reports / Objectives | PASS | PASS navigation | Empty commun | Vide réel observé | PASS | N/A sans ligne | N/A | PASS visible | Rapports capturés ; objectifs DOM | NOT_VERIFIED | NOT_VERIFIED |
| Accueil | PASS | PASS contenu | PASS 2:1/accents sobres | N/A | N/A | N/A | N/A | PASS identité officielle | PASS desktop actuel | PASS contenu desktop/tablette/mobile | PARTIAL : contenu sans overflow ; contexte organisation Topbar contraint en 390 |
| Choroplèthe France / USA-Californie | PASS labels | REUSE | N/A | N/A | REUSE | N/A | Régions locales ; single-fill testé, live sans mesures régionales | REUSE | REUSE | PARTIAL | PARTIAL |

## Routes et sous-vues à ne pas perdre

Base tenant de recette : `/asteria-industries` ; projet existant : `c2900000-0000-4000-8000-000000000001`. Aucun nouveau projet ni document créé.

- Commerce : `/commerce`, `/commerce/tiers`, `/commerce/workflow`, `/avant-vente`, `/commandes`, `/commerce/previsions` ; sous-vues Tiers, Opportunités/Documents/Imports/Revues, Cockpit/Prévisions Synthèse/Analyses/Alertes.
- Projet : `/projects`, `/projects/overview`, `/projects/workflow`, `/projects/gantt`, `/projects/timeline`, `/projects/performance`.
- Détail : `/projects/<id>` ; sélecteur cockpit, architecture/WBS, planning, team/compétences, quality, finance, access/historique.
- Aliases source : overview/detail → cockpit ; architecture → WBS ; resources → team ; quality/risks/actions/deliverables → quality ; access/sharing/access-sharing → access. Rapports et objectifs utilisent le même shell de registre, avec un mode et une source distincts.
- Accueil : `/dashboard` ; Admin référence : `/admin/utilisateurs`.

## Familles et conditions finales

Headers, aide, workflow, KPI, table/toolbar, badge, cards, formulaires/drawers, graphiques et empty states ont des preuves partielles ou réutilisées ci-dessus. Copier/export/fullscreen/dirty guard non impactés sont conservés. Ni leurs acquis ni les 76 tests ne prouvent automatiquement toutes les routes et tailles.

À compléter en Chrome : derniers rendus corrigés, couverture light/responsive Projet et sous-vues, familles avec données non observées, détails de formulaire accessibles selon droits. Aucune sauvegarde distante. `CODEX_VISUAL_QA_EXHAUSTIVE = NOT_COMPLETE`, baseline non figée.
