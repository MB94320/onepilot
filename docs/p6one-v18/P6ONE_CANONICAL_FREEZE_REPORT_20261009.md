# Canonical Freeze — reprise du checkpoint

09/10/2026. Repository produit : `C:\projets\onepilot`. HEAD observé : `cea7fc9e2d0028075e30b641daaf6283f7190745`. Working tree dirty préexistant conservé ; aucun reset, stash, commit, push, nettoyage ou changement distant. Les deltas Auth/backend/SQL déjà présents ne sont pas attribués à cette reprise UI.

`P6ONE_COMMERCE_PROJECT_HOME_CANONICAL_FREEZE_FAIL` — le freeze officiel n’est pas démontré. `REMOTE_MUTATION = NONE`, `SQL_MUTATION = NONE`, aucun nouveau module.

## Corrections terminées dans la reprise

- AVV/Delivery : tokens de diagramme et rôles typographiques communs ; 22 segments, géométries métier, liens et seuils 80/65/>0 conservés. Fonds décoratifs AVV/Delivery retirés, sans retirer les flèches ni capacités.
- Gantt : charges affichées par le formatter commun avec une décimale, sans arrondir silencieusement les fractions à l’entier.
- Aide : sections canoniques ; icône facultative correctement rendue. L’erreur React observée lors de l’ouverture a été corrigée et l’aide a ensuite réellement été ouverte en Chrome.
- Accueil : structure et loaders conservés ; wallpapers/logo officiels, présence compacte ; accents de headers facultatifs centralisés et sémantiques. Composition 2:1 et récents utilisateur/tenant réels conservés.
- Compétences Projet 360 : le périmètre radar permanent est devenu un filtre rétractable commun ; critères et calculs inchangés.
- Historique des accès Projet : dates du read-model d’affichage raccordées au formatter central, sans changer les grants ni leur signification.
- Grilles de formulaire : règles de table communes étendues aux portails de drawers ; tokens de fond/contour communs, suppression de l’ombre locale ; charge explicitement en h.
- WBS vide : remplacement du bloc blanc legacy par `P6EmptyState`.
- Timeline : suppression du second cadre autour du contenu déjà placé dans une section canonique ; fonctionnalités de navigation/copie/fullscreen conservées.

Les trois derniers correctifs (grilles portées, WBS vide, cadre Timeline) nécessitent encore leur confirmation visuelle après compilation. Ne pas utiliser leurs captures antérieures comme preuve de leur nouveau rendu.

## Gates acquis sur les derniers deltas

| Gate | Preuve | État |
|---|---|---|
| Tests ciblés Golden | 76/76, exit 0, commande Node strip-types, chunk 2ec291 | PASS |
| TypeScript | `tsc --noEmit --incremental false`, session 22377 exit 0 | PASS |
| ESLint ciblé large | composants P6/Golden/Projet/Commerce et adaptateurs touchés, session 18602 exit 0, aucune sortie d’erreur/warning | PASS |
| Build webpack | Session 17926 exit 0 ; compilation 26,8 s, TypeScript 38,9 s, génération 23/23 pages, traces terminées | PASS |
| Git diff check | Dernier delta : exit 0, chunk c34a74 ; avertissements LF/CRLF uniquement | PASS |

Les 76 tests comprennent des contrats de source, des tests de formatters/agrégation et des régressions UI ciblées. Ils ne sont pas 76 workflows E2E. Les acquis LOT6B et les exports/copies/fullscreen non impactés restent réutilisés, sans replay de lot.

## Preuves Chrome de la reprise

Captures conservées dans le workspace documentaire : `docs/p6one-v18/evidence/canonical-rebuild-20261009`. Le package utilise une allowlist : aucun parcours récursif de ce dossier (il contient notamment une jonction node_modules et des captures rejetées).

- Admin sombre : tableau réel, TH 600 / TD 400 ; référence claire précédente réutilisée.
- Commerce : Cockpit, Tiers, Opportunités, Offres, Commandes et Prévisions observés. Captures light ajoutées pour Cockpit/Opportunités/Offres/Commandes/Prévisions, dark Opportunités recapturé ; preuves dark non impactées réutilisées. Date cible 18/12/2026 et unités réelles visibles. Une lecture initiale vide avant arrivée des données ne doit pas être confondue avec la liste finale chargée.
- Aide commune ouverte sur Cockpit Commerce, drawer à droite, contenu lisible.
- Projet détail : identité/contexte et courbes conservés ; captures light/dark disponibles, sans assimilation des zones hors viewport à une revue complète.
- Projet 360 : Qualité AVV/Delivery réellement capturée light/dark ; Compétences et Finance inspectées ; Historique, WBS, Rapports/Objectifs observés dans leur état vide actuel. Aucun dataset créé pour ces zones.
- Projet : Planning, Timeline, Performance et Exécution/revues inspectés. Le bloc WBS blanc et le cadre Timeline superflu ont été détectés puis corrigés, mais leurs captures pré-correction ne sont pas des preuves finales.
- Accueil : captures actuelles desktop light/dark, tablette 768×1024 et 1024×768, mobile 390×844 ; mesures sans débordement horizontal. Desktop conserve le 2:1 ; petit écran empile les blocs. Récents réels, risque critique réel, absence honnête d’agenda et de jalon du mois. La capture mobile actuelle révèle cependant un libellé d’organisation trop contraint/masqué par les actions du Topbar : le shell mobile n’est pas déclaré PASS sur la seule absence de débordement DOM.
- Choroplèthe : preuves régionales locales France/USA-Californie acquises et conservées ; aucun national propagé. La preuve live d’un unique polygone régional coloré n’est pas assimilée à la visualisation d’un scope régional actuellement sans données. Les tests d’agrégation couvrent cette règle.

## Limites et blocages à la clôture

Chrome a fermé son canal pendant la navigation responsive finale. L’inventaire disponible ne contient ensuite plus Chrome, uniquement le navigateur intégré/MCP Apps. Reconnexion demandée sans ouvrir Auth ni changer de backend. L’authentification du navigateur intégré n’est pas substituée à la session Chrome de recette.

Certaines captures ont été tronquées ou mal assemblées ; elles sont exclues de l’allowlist de livraison. Les screenshots `freeze-project-planning-dark`, `freeze-project-timeline-dark` et `freeze-project-skills-form-light-current` prouvent les défauts détectés AVANT les derniers correctifs, pas leur réparation.

`CODEX_VISUAL_QA_EXHAUSTIVE = NOT_COMPLETE`. `DEAD_CONTROLS = UNKNOWN` pour le périmètre exhaustif ; les contrôles réellement testés restent acquis. `LEGACY_VISUAL_REMAINS = UNKNOWN` tant que la dernière passe n’est pas close. Aucune valeur zéro n’est déduite d’un scan de texte.

`FORM_SAVE_REMOTE = NOT_VERIFIED` : l’environnement local utilise des sources distantes et aucune mutation n’est autorisée. Les formulaires/annulations consultés ne sont pas une preuve de sauvegarde distante ; droits existants préservés, pas de bypass.

## Action restante exacte

1. Récupérer le canal Chrome existant, sans refaire l’inventaire du repo ni rouvrir Auth.
2. Revoir seulement les derniers deltas : WBS vide sombre, Timeline sans cadre redondant, grille de compétences dans drawer light/dark ; vérifier leur fond, TH 600/TD 400 et scroll.
3. Finir la couverture manquante de routes/familles/light/responsive selon la matrice, avec captures exploitables. Les aliases partageant exactement le même composant sont tracés comme aliases, pas comme nouveaux workflows métier.
   En 390×844, mesurer puis corriger le partage de largeur entre contexte organisation et actions du Topbar commun, sans modifier la résolution tenant ni les droits. Vérifier la correction sur toutes les routes utilisant ce shell.
4. Mettre les compteurs et la baseline à PASS uniquement après ces preuves. Pas de reprise LOT6B, pas de nouveau chantier PDF ni mutation distante.

## Dette et évolutions préservées

Les futurs documents de suivi Projet (PMP/PAQ/CR/COPIL etc.) restent hors scope ; pas de CTA PDF générique ajouté. Les sources absentes d’agenda et les vues sans données sont annoncées, non remplies artificiellement. Les adaptateurs legacy encore consommés sont des délégations temporaires documentées, non supprimées à l’aveugle.

La revue React a guidé l’icône optionnelle, les dépendances stables, l’absence de nouveaux listeners/fetches et la conservation des états ; elle ne remplace pas la QA produit. Le standard préparé est [P6ONE_CANONICAL_UI_BASELINE_V1](P6ONE_CANONICAL_UI_BASELINE_V1.md), statut `PROPOSED_NOT_FROZEN`.
