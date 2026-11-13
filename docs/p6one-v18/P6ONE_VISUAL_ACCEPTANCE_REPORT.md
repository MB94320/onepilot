# P6ONE — acceptation canonique UI

Checkpoint courant, 09/10/2026 : [rapport de reprise](P6ONE_CANONICAL_FREEZE_REPORT_20261009.md). 76/76 tests ciblés, TypeScript, ESLint, build webpack et diff-check PASS ; QA visuelle exhaustive NON TERMINÉE après perte du canal Chrome. `P6ONE_CANONICAL_UI_BASELINE_V1 = NOT_FROZEN`. Les résultats du 08/10 ci-dessous sont historiques et ne remplacent pas ce verdict.

Date : 08/10/2026. Repository exécuté : `C:\projets\onepilot`. `P6ONE_CANONICAL_UI_REFOUNDATION = IN_PROGRESS`. Aucun ZIP PASS produit. `REMOTE_MUTATION = NONE`.

## État technique capturé

| Gate | Résultat au checkpoint | Preuve |
|---|---|---|
| Tests Golden convergence + conformance | PASS — 26/26 | Node strip-types ; exit 0, session 88648 |
| TypeScript | PASS | tsc --noEmit --incremental false exit 0 (61041) ; vérification finale intégrée au build PASS après dernier hunk |
| ESLint ciblé large | 0 erreur / 1 warning corrigé | Exit 0 session 6634 ; import ProjectDetail inutilisé retiré |
| ESLint retest des 4 fichiers badge/detail | PASS — aucune erreur ni warning | Exit 0, session 40139 ; le seul warning large a été corrigé |
| Build principal | PASS | Next 16.2.7 Turbopack ; compilation, TypeScript, génération 23 pages ; exit 0 (17803) |
| git diff --check | PASS — tracked diff | Commande dédiée avec `exit $LASTEXITCODE` : exit 0 ; avertissements CRLF uniquement. Les fichiers untracked ne sont pas inclus par Git dans cette commande |

Premier run ciblé : 24/26, deux échecs de marqueurs sémantiques fullscreen. Réparation : attributes transmis sur le même P6SemanticBadge, marqueurs de cellules conservés et ton cohérent. Retest : 26/26. Aucun affaiblissement de test ni style local ajouté.

Les 70 tests du package précédent et les preuves métier LOT6B sont historiques ; ils ne sont pas assimilés à une acceptation visuelle des nouveaux deltas. Aucun replay LOT6B/PG ni mutation DB dans cette reprise.

## Preuve navigateur et blocage

Preuve directe : opportunité ASTERIA existante, même dataset en Tableau/Cartes/Kanban, date 18/12/2026 et unités €/% ; [capture Cartes desktop light](<C:/Users/moham/OneDrive/Documents/ChatGPT/P6ONE SaaS V18 — CANONICAL PLATFORM REFOUNDATION 2/docs/p6one-v18/evidence/canonical-ui-20261008/commerce-cards-desktop-light.jpg>). Son inspection confirme encore deux niveaux de pagination affichés : tableau et lot serveur. Unifier leur présentation sans appauvrir la lecture métier.

Le canal Chrome a ensuite expiré. Après reconnexion annoncée : onglet existant en timeout `Emulation.setFocusEmulationEnabled`, nouvelle tab en timeout REPL ; un inventaire intermédiaire ne listait plus Chrome. Une nouvelle reconnexion a finalement exposé Chrome 4 et permis une lecture DOM + screenshot de Projet 360, route `/asteria-industries/projects/c2900000-0000-4000-8000-000000000001`. Le changement de viewport 1440×900 a ensuite été suivi de timeouts Runtime puis fermeture du canal (`native pipe closed`). Le reset du viewport a été tenté avant la fermeture, sans confirmation de son résultat. Ne pas déclarer ce breakpoint validé.

Observation directe supplémentaire : courbe en S présente avec VP/VA/CR, mais graduations numériques sans unité ; radar présent. Ce défaut d'unité est réel, pas déduit d'un scan statique. Aide/fermeture/focus n'ont pas pu être validés après le changement de viewport.

Un serveur Next dev existant a été détecté ; le lancement concurrent a refusé la duplication (PID 176064). Aucun processus tué, aucun bypass Auth, aucune substitution de rendu.

Cette capture ne certifie pas les derniers deltas partagés. Les comparaisons côte à côte, cartes régionales, copy/export réels, formulaires et toutes les familles restent à recetter sur le produit réel.

## Dépendances géographiques

Contrôle local unique : `package.json` et lockfile déclarent `world-atlas` 2.0.2 et `world-countries` 5.1.0. Géométries importées depuis `world-atlas/countries-110m.json`, registre pays depuis `world-countries` ; aucun `fetch`/URL runtime tiers trouvé dans ces deux consommateurs ciblés. Compilation principale réussie ; mesure chiffrée du poids client non acquise.

`node_modules/world-atlas/LICENSE` : ISC. `node_modules/world-countries/package.json` déclare `ODbL-1.0` (champ `licenses`), pas MIT. La note visible actuelle cite les géométries Natural Earth et régions IGN/INSEE, mais pas encore ce registre pays. Avant livraison finale : notice/attribution du registre et validation de compatibilité de sa redistribution. Aucun avis juridique de compatibilité n'est prétendu ici ; pas d'audit juridique global ni de remplacement de dataset improvisé.

## Verdict par famille

`FAIL` ci-dessous signifie critère final non démontré ou écart restant ; pas perte des acquis métier.

| Famille | Acceptation finale | Cause / prochaine preuve |
|---|---|---|
| Header / Help / Workflow / KPI | FAIL | Comparaisons multi-modules, dimensions et placement après deltas |
| Table / Toolbar / Card / ViewSwitcher / Badge | FAIL | Unification code présente ; comparaison, sombre/fullscreen et mobile à finaliser |
| Kanban | FAIL | Rendu Commerce observé ; dernière version/fullscreen transverse non prouvée |
| Chart / color registry | FAIL | Palette partagée présente, séries locales restantes et axes/unités à vérifier |
| Map / region aggregation / gradient | FAIL | Calculs ciblés PASS ; rendu réel par région/légende/viewport/export manquant |
| Filter / Search / Accordion | FAIL | Raccordements présents ; filtre partagé visuel ancien et revue toutes routes ouverte |
| Form / Drawer / Button / ActionMenu | FAIL | Taxonomies, unités, dirty navigation et interactions complètes non prouvées |
| Fullscreen / Copy / Export | FAIL | Contenu utile et artefacts réels par famille non encore inspectés |
| Light/dark / Responsive / Accessibility | FAIL | Comparaisons actuelles 390×844 / 768×1024 / 1440×900 non complètes |

`PROJECT_LEGACY_REMAINS = UNKNOWN`, `COMMERCE_LEGACY_REMAINS = UNKNOWN`, `GLOBAL_LEGACY_REMAINS = UNKNOWN`, `UNUSED_LEGACY_COMPONENTS = UNKNOWN`, `DEAD_CONTROLS = UNKNOWN`. Ne pas remplacer une absence de scan par zéro.

## Reprise exacte

1. Conserver les résultats techniques ci-dessus ; aucune commande de gate ne reste en cours. Ne pas rejouer les succès sans nouveau delta les impactant.
2. Fermer les écarts UI listés dans la matrice legacy, par primitives communes et patchs minimaux.
3. Rétablir un canal Chrome utilisable et réobserver le produit ; ne pas rouvrir Auth.
4. Recetter les six pages Commerce, Admin, Projet et Projet360 ; mêmes familles, deux thèmes, trois tailles. Capturer des comparaisons utiles et l'état observé.
5. Tester contrôles visibles, copier/exporter vers de vrais artefacts, fermeture dirty, datepicker, focus ; aucune sauvegarde distante.
6. Rejouer uniquement les gates impactés par une nouvelle correction. ZIP et verrouillage baseline uniquement après vrai PASS.

## Documents de pilotage

- [Standard](P6ONE_UI_CANONICAL_STANDARD.md)
- [Composants](P6ONE_UI_COMPONENT_MATRIX.md)
- [Legacy](P6ONE_UI_LEGACY_REMOVAL_MATRIX.md)
- [Commerce](P6ONE_COMMERCE_FINAL_VISUAL_REPORT.md)
- [Projet](P6ONE_PROJECT_REFOUNDATION_REPORT.md)
- [Projet360](P6ONE_PROJECT360_REFOUNDATION_REPORT.md)
- [Réemploi futur](P6ONE_FUTURE_MODULE_UI_REUSE_MATRIX.md)

LOT6C, Finance, Document Factory et P6ONE AI : non démarrés. Code serveur, SQL, RLS/RBAC/ACL et métier : non refondus. Les skills React best practices et verification ont guidé les contrôles de hooks, dirty/focus/listeners et la séparation entre code, test et preuve UI réelle.
