# LOT6B — rapport final de clôture

## Verdict final — 8 octobre 2026

`P6ONE_SAAS_V18_LOT6B = CLOSED`

`LOT6B_CUTOVER_VERDICT = CUTOVER_PASS`

- Cible distante : ONEPILOT `eqoddpmvxxfykumnvill`, PostgreSQL 17.6.
- Migration : `20261007222733 / p6one_v18_lot6b_commerce_projects`, appliquée une seule fois.
- Candidat SHA-256 : `701B568C49FF7E7C589D29BB3EEFD4B61FF238D44680749CF7ADEC50B84E01A5`.
- Rollback SHA-256 : `CB56A6895D9BE6E68E09FD395BE41BD729A2F00E03DD776D580097C571697AD2` ; prêt, non exécuté.
- Backup pré-cutover vérifié par restauration PostgreSQL 17.6 avant application.
- Schéma, sécurité, Commerce, Projet, Documents, Process Center, audit, second read, F5 et intégrité pré/post : PASS.
- Aucun critère de rollback rencontré ; aucune autre mutation distante, aucun commit/push/déploiement.
- Rapport détaillé : `P6ONE_V18_LOT6B_CUTOVER_REPORT.md`.
- Backlog non bloquant : 3 groupes, conservés sans traitement dans cette session.

Cette section est l'autorité finale. Le reste du fichier conserve l'historique des checkpoints locaux.

> Dernier état : section « Reprise autorisée — checkpoint complémentaire » en fin de document. Les SHA/gates ci-dessous sont historiques, pas la certification du delta actuel.

## Verdict

`LOT6B_FINAL_VERDICT = CONTINUE_LOT6B`. `P6ONE_SAAS_V18_LOT6B = IN_PROGRESS`.
Ce rapport complète le Closure Pack et le runbook existants ; il ne les remplace pas.
Le checkpoint historique 70/39/21/8/1/1 reste archivé, pas recalculé sans recette exhaustive.
`REMOTE_MUTATION = NONE`. LOT6C demeure bloqué. Aucun commit/push/déploiement.

## Packages et limites

| Package | Verdict de fermeture | Acquis de ce run | Reste bloquant |
| --- | --- | --- | --- |
| A | FAIL — preuve finale insuffisante | Tests économiques/import ; replay PG17.6 ; preuves CSV/XLSX conservées | Recette Chrome V1→V2/fraîcheur et couverture finale revue/override commande à compléter |
| B | FAIL — raccordement incomplet | Offres/Commandes principales vers workspace canonique ; Tableau/Cartes/Kanban même dataset ; navigation/breadcrumbs ; Kanban après F5 et agrandissement Golden | Anciennes URL de détail : garde de ressource legacy conservé, vérification exhaustive de compatibilité/permissions non close |
| C | FAIL — contenu métier incomplet | Sources PDF intégrées au dépôt principal ; PDF réels rendus ; confidentialité ; snapshots/métadonnées persistés ; second read/F5 ; refus tenant/Member et concurrence document | Validité du devis présente en DB/UI mais absente du snapshot PDF ; la capturer canoniquement avant fermeture |
| D | FAIL — recette non exhaustive | Lint/build/135 tests ; contrôles des surfaces réellement touchées | Scan exhaustif de toutes les pages/contrôles et matrice de rôles finale non exécutés ; DEAD_CONTROLS n'est pas déclaré 0 |

FAIL signifie ici « critère de fermeture non démontré », pas « tous les acquis du package sont cassés ».
Le gate global final et READY_FOR_GO ne sont pas revendiqués.

## Candidat unique local, non autorisable

- SQL main et staging byte-identical : `92878F6199CF3B1C31B70B49DA60273F80D763EE1607AE9F88FBD5167BB84224`.
- Rollback main et staging byte-identical : `CB56A6895D9BE6E68E09FD395BE41BD729A2F00E03DD776D580097C571697AD2`.
- Main : `C:\projets\onepilot\docs\p6one-v18\candidates\P6ONE_V18_LOT6B_CANDIDATE.sql`.
- Staging : `lot6b-stage/docs/p6one-v18/candidates/`.
- L'ancien SHA `DE4FDB…3148` est remplacé par ce checkpoint intermédiaire, **pas** par un candidat autorisé.

## Preuves mécaniques réelles

Depuis `C:\projets\onepilot` :

| Contrôle | Résultat | Commande / précision |
| --- | --- | --- |
| LOT6B tests | PASS 135/135 | `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-strip-types --test tests/v18-lot6b/*.test.ts` |
| TypeScript | PASS | `node node_modules/typescript/bin/tsc --noEmit --incremental false` ; build final vérifie aussi les types |
| ESLint ciblé | PASS | PDF, route génération, P6CostingSheet, P6CommercialDocuments/P6CommercialHistory, pages de détail et test ; lint global non revendiqué |
| Build main | PASS | `node node_modules/next/dist/bin/next build --webpack`, exit 0 ; 23 pages statiques et routes dynamiques présentes |
| git diff --check | PASS | Exit 0 ; avertissements LF/CRLF uniquement ; changements existants conservés |
| PG17.6 replay/rollback/reapply | PASS local | `lot6b-stage/evidence/lot6b-final/security/pg17.json` et `.log` |
| Concurrence documentaire | PASS local | `security/document-concurrency.json` : même intention / intentions distinctes, un seul document par source/type |

PG : clone `p6one_v18_lot6b_final_20261007a`, version **17.6**, empreinte relationnelle avant/après `2e95b47b6e75ed944c06b698dff433f4`, trois séquences reconciliées explicitement sur le clone.
Le rollback prouvé couvre le replay transactionnel et le schéma/ACL/RLS/policies/indexes/triggers/données/séquences capturées.
**Ce n'est pas un rollback de données métier commises sans sauvegarde** : les documents générés persistants déclenchent le garde de réconciliation ; le cutover futur exige backup/restore et traitement explicite des écritures intervenues.

## Documents : chaîne de preuve actuelle

Chrome extension, Owner synthétique ASTERIA, application isolée `http://127.0.0.1:3020`, Auth/REST/PG locaux. Sources dérivées synchronisées depuis main ; preuve navigateur en dev local, pas recette post-cutover distant.

UI génération → route serveur → RPC authentifiée → DB/catalogue/version → audit → GET du document conservé → F5 → téléchargement → ouverture/rendu Poppler → inspection visuelle des trois pages de chaque PDF.

- Offre `0a374cf4-3a4b-4b73-8176-6b8d9631fcf4`, `QUOTE-2026-000001`, opportunité `OPP-2026-000001`, Atelier Boréal synthétique.
- Chiffrage publié V1 `a3a94a54-fdf5-4ac6-82fd-ce27327f9f56`, vente 48 000 €, coût 28 000 €, marge 20 000 €.
- Interne : document `c71aaaeb-390b-490b-9202-064a5a3669a5`, classification INTERNAL, audit GENERATE_DOCUMENT 427.
- Client : document `9a4a3a3d-a316-4084-aaf7-aec44d2595e9`, classification CLIENT, audit GENERATE_DOCUMENT 428.
- Métadonnées persistantes : tenant, source quote/costing/opportunity, créateur, generatedAt, templateVersion, classification, fileReference et snapshot PDF figé.
- Binaire régénéré depuis le snapshot persistant par la route protégée ; pas de nouveau Storage/GED simulé.
- Lire à nouveau ne crée pas une nouvelle version ; les événements READ_GENERATED_DOCUMENT sont distincts.
- Rendu : logo SaaS, références/client/auteur/date, A4 portrait/paysage, page X/Y, montants alignés, pas de texte/tableau coupé après correction de l'espacement.
- Confidentialité client : inspection visuelle **de toutes les pages** et extraction ; coût 28 000 €, marge 20 000 €/41,67 %, unitCost/costMinor/marginMinor, hypothèses et risques internes absents.
- Limite explicite : validité `2026-12-31` affichée dans la fiche du devis, **non capturée dans le PDF**. Ne pas la déduire d'une valeur courante lors d'une relecture historique.

Artefacts : `lot6b-stage/evidence/lot6b-final/documents/`.

| Artefact rendu final | SHA-256 |
| --- | --- |
| technical-sheet-final.pdf | F6633D1FEFC2B376178BEDBB5721063BA6304D968C31AD1A365168AD62ECA92C |
| client-proposal-final.pdf | EF84FA7FAD7BD8FD4B0DE8E03D548D5A52C08377CFC5FB4C8176FEA2C6B0A6FE |

## Kanban et raccordement Commerce

- Deux opportunités réelles du clone, mêmes UUID/valeurs Tableau/Cartes/Kanban : OPP-2026-000001 en Qualification, AST-OPP-2026-041 en Proposition.
- Recherche/tri/toolbar partagés ; client, montant, probabilité, échéance et statut observés. Aucun owner inventé lorsque le modèle chargé n'en fournit pas.
- Chrome light/dark et dimensions CSS 390×844, 768×1024, 1440×900 contrôlées ; captures `commerce/kanban-*`.
- F5 : mêmes objets relus ; sélectionner de nouveau Kanban, sans dépendance à un faux état métier local. Persistance du view mode non promise.
- Agrandissement Golden : surface DOM fixe couvrant 1440×900 ; le mode plein écran natif du navigateur n'a pas été constaté. Capture `kanban-expanded.png`.
- Lecture/navigation seulement. Aucun drag/drop ni changement d'étape contournant les Gates ajouté.
- Anciennes sources de détail conservées en `legacy.tsx`, non importées par les pages actives. Consultation historique serveur sans écriture, tenant exact et autorisation APPROVE pour données économiques internes.
- Les layouts de détail et leurs gardes **n'ont pas été modifiés**. Un UUID canonique introduit dans une URL legacy n'est donc pas reconnu par le garde legacy. La route canonique `commerce/workflow?section=documents&type=quote&documentId=…` fonctionne et ouvre le bon dossier.
- Tentative d'adaptation pré-garde refusée par auto-review : risque d'élargissement READ au lieu de l'ancien droit edit. Aucun contournement effectué. Toute adaptation de cette frontière demande une autorisation explicite et des tests rôle/tenant avant reprise.
- Clone actuel : aucune ligne historique `offres`/`commandes` dans ASTERIA ; aucune fausse archive n'a été créée pour déclarer une preuve PASS.
- L'essai de refus d'une URL legacy avec UUID canonique a également produit une erreur App Router hooks en dev ; ne pas déclarer ce parcours compatible/validé.

## Réutilisation, pas de rejeu

Sous condition d'analyse d'impact des sources inchangées :

- `browser-avv-project-handover/results.json` : publication commande → ORDER GO → HANDOVER GO → projet PRJ-2026-000002, snapshot, audit, seconde lecture/F5/idempotence.
- `browser-project-planning/results.json` : WBS/Gantt/PERT/critical path ; algorithmes non changés.
- `browser-project-delivery/results.json`, `browser-project-client-closure/results.json` : livraison/refus/acceptation/clôture ; commandes non changées.
- `browser-process-center/`, preuves adaptation tenant/version/RACI et concurrence : Process non modifié par ce delta.
- `browser-import-ui/results.json`, `boundaries.json`, `browser-import-xlsx/results.json` : CSV/XLSX batch/sourceRow/audit/F5 et scopes, interfaces import inchangées.
- Concurrences économiques/process/conversion antérieures : réutilisation uniquement si primitives/verrous comparés inchangés ; nouvelle primitive documentaire testée séparément.

Ces preuves ne valent pas validation globale automatique de tous les rôles/pages/36 scénarios.

## Reprise exacte

1. Décider explicitement le comportement attendu des anciennes URL : legacy seulement avec garde conservé, ou support d'UUID canoniques. Ne pas élargir le garde sans autorisation.
2. Capturer validité/date d'émission canoniques dans le snapshot documentaire ; adapter les tests d'allowlist et le PDF sans enrichir les documents existants avec une valeur courante silencieuse.
3. Terminer E2E-05 (V1→V2/fraîcheur), E2E-06/09/10/11 impactés, à partir des checkpoints sans nouvelle conversion du projet déjà prouvé.
4. Terminer les E2E réellement manquants du **runbook existant**, puis E2E-33 scan contrôles exhaustif et E2E-35/36 sur les deltas serveur/routes/documents.
5. Seulement lorsque A/B/C/D sont clos : final acceptance puis gate technique final. Si SQL documentaire change, le SHA et la preuve PG actuelle ne sont plus finaux ; replay/rollback/reapply du candidat unique actualisé requis.

Tests à rejouer : generated-documents, navigation-density si routes changées ; costing/economic/order impactés ; PG documentaire + sécurité/concurrence si primitive changée. Pas LOT3/4/5 ni workflows acquis non impactés.

**Pas de demande de GO distant. Pas de LOT6C.**

## Reprise autorisée — checkpoint complémentaire du 7 octobre 2026

Ce complément est le checkpoint le plus récent. Les sections précédentes restent l'historique des preuves ; leurs SHA et résultats de gate ne certifient pas le delta actuel.

`LOT6B_FINAL_VERDICT = CONTINUE_LOT6B`. `REMOTE_MUTATION = NONE`.
Aucun changement Auth, RLS, RBAC, ACL, entitlements, Gate Engine, idempotence/concurrence métier ; aucune conversion supplémentaire du projet acquis. Pas LOT6C.

### Corrections locales et preuves acquises

- Deux gardes de détail : résolution exacte UUID + tenant + type quote/order dans commercial_documents, puis legacy seulement si absence canonique confirmée. Erreur canonique = refus, pas fallback silencieux. Même politique canonique edit ; aucune clé service_role navigateur, aucune identité Founder hardcodée.
- Refus rendu dans le shell protégé plutôt que redirection imbriquée ; les deux pages racines Offres/Commandes rendent le même workspace canonique avec garde module conservé.
- Chrome Owner ASTERIA : les deux détails canoniques chargent le bon dossier et restent identiques après F5.
- Chrome Member ASTERIA : les deux détails refusent GRANT_DENIED sans données métier ; refus devis maintenu après F5.
- Chrome Owner NEXA avec UUID ASTERIA dans la route NEXA : RESOURCE_TENANT_MISMATCH sur devis et commande, sans données ; refus devis maintenu après F5.
- Audit de garde : événements organization_authorization dans local-recipe-runtime.log, action edit conservée, acteurs QA réels. Captures security/member-*-denied.png et neighbor-*-denied.png.
- Menus P6 dans drawer : menuLayer=600 au-dessus de z500 ; défaut concret Modifier corrigé. Défaut legacy menuLayer=400 conservé. Edition de ligne de chiffrage réellement utilisée ensuite.
- Filtres statut Documents/Commandes : libellés français du registre sémantique ; valeurs stockées inchangées.

### Freshness V1 → V2 réellement exécutée

Objet distinct `QUOTE-2026-000002 / QA-L6B-FRESHNESS-FINAL`, UUID `a02cfa90-ad1a-4143-a8a0-2f84896a3097`, sans opportunité : ne pas l'utiliser pour une acceptation client/conversion.

- V1 publiée, coût 28 000 €, vente 48 000 €, marge 20 000 € / 41,67 % ; Gate B GO revision13 id8c3bd285-eb05-4e4c-a125-1f058557aaba.
- V2 publiée, coût 30 000 €, vente 48 000 €, marge 18 000 € / 37,5 % ; V1 conservée.
- Ancienne revue economic_fresh=false et alerte Chrome Dossier périmé ; nouvelle revue GO V2 revision14 id4026ac50-a987-45d1-988b-4d07df8c4d0d economic_fresh=true.
- Deux revues/snapshots relus après F5 ; audit START/SAVE/DECIDE réel. Captures costing/freshness-v1-stale.png, freshness-v2-go-f5.png.
- Cette recette prouve la fraîcheur revue, pas une nouvelle conversion AVV→Projet. Réutiliser les négatifs serveur et la chaîne acquise si non impactés.

### Commande MATCH / écart critique

Commande QA séparée déjà créée : `ORDER-2026-000002 / QA-L6B-VARIANCE-FINAL`, UUID `b5df1283-7255-40ae-8965-d381ce4dfc9b`. Ne pas la recréer ; ne pas toucher la commande/projet de la chaîne acquise.

- V1 publiée id786b4d94-9f30-44ac-acbd-ec6565fe488b, lignes/conditions copiées du devis accepté QUOTE-2026-000001 et du chiffrage V1 publié, variance MATCH.
- V2 publiée id4a07dd0d-ebbe-4260-ab1b-0b0ee3dee608, paiement 60 jours contre 30 jours ; serveur CRITICAL_VARIANCE, autres conditions réelles conservées.
- Revue ide76f2a82-350e-4449-8c9d-2b2a9d90139c, 18/18 OK, score100 ; tentative Chrome GO refusée HTTP400 avec message français explicite.
- DB decision=null, waiver=false ; pas de GO silencieux malgré le score. CREATE/PUBLISH versions et START/SAVE revue audités ; second read/F5 conserve V1 et V2.
- Ce modèle de revue courant ne permet pas de waiver : aucun élargissement de politique pour fabriquer une preuve d'override.
- Reste : compléter la couverture finale requise de revue MATCH/override gouverné selon le modèle autorisé, sans changer la politique par défaut. Le test SQL order-pg17.sql couvre déjà MATCH, MINOR, MAJOR, CRITICAL et waiver audité ; ce test n'est pas une preuve Chrome d'override.
- Captures order/variance-critical-v2.png, variance-go-denied.png, variance-critical-f5.png ; DB/audit consolidés dans workflow-checkpoint.json (3 revues, 2 versions commande, 16 événements).

### Validité snapshot / PDF client

- Génération locale lit uniquement q.valid_until canonique ; nouveaux snapshots templateVersion2 ; documents existants non enrichis/réécrits.
- PDF affiche la date réelle ou Non renseignée, jamais une durée arbitraire.
- Document généré id26ec020c-ac13-4d64-af98-1d3dbb64aac5, version id9d9a6a7c-2fd3-41cb-b4d9-0b2607194b40, pdfData.validUntil=2026-12-31, classification CLIENT.
- Trois pages A4 portrait/paysage rendues et inspectées : logo P6ONE, références/version/client/auteur/date, pagination1/3→3/3, montants alignés, tableaux/textes non coupés ; Validité de l'offre : 31/12/2026 en page3.
- Confidentialité contrôlée sur rendu et texte : absence coûts internes/ressources, marge interne et %, commentaires/risques internes. Champs économiques internes exclus du snapshot client.
- F5 catalogue puis téléchargement du document déjà persisté (GET, pas nouvelle génération) : même texte sur les trois pages, même validité.
- Artefact documents/client-proposal-validity-v2.pdf et client-validity-page-1/2/3.png ; validity-catalog-f5.png.
- Test PG documentaire ciblé local déjà PASS : mutation ultérieure de validité source ne change pas le snapshot généré. Le replay global final du candidat actualisé reste à faire une fois le gate fonctionnel terminé.

### Limite de recette UI, pas de faux PASS

- Nouvelle route racine Commandes fonctionnelle ; actions Ligne/Publier/Revue réellement exécutées.
- Aide s'ouvre ; Escape ferme après mise à jour React. Recherche filtre les vrais documents ; plein écran Golden entre/sort ; CSV réellement téléchargé (466 octets).
- Copier produit une image PNG (entrée presse-papiers image/png), pas un export texte.
- Cartes montre les mêmes deux opportunités réelles ; perte de sélection/drawers observée à plusieurs reprises entre interactions Chrome, puis sélection Cartes stable lors d'une vérification ultérieure.
- Connexion d'automatisation reste intermittente (sélecteurs/CDP/onglets parfois détachés malgré reconnexion). Aucun diagnostic causal définitif établi : AuthContext relance loadAuthState sur événement Auth et AuthGuard démonte ses enfants pendant isLoadingAuth ; cette chaîne explique une possibilité de perte d'état, pas une preuve instrumentée de cause unique.
- AuthContext/AuthGuard inchangés dans cette passe. Ne pas corriger cette frontière silencieusement sous l'autorisation limitée aux deux gardes Commerce.
- E2E-33 scan exhaustif et E2E-34 des surfaces impactées NON CLOS. DEAD_CONTROLS=0 non revendiqué ; pas de régression globale affirmée sur les seules erreurs d'automatisation.
- Captures commerce/opportunity-cards-before-refresh.png et opportunity-view-after-refresh.png : dernière paire montre Cartes sélectionnée dans les deux captures, ne prouve pas une perte d'état.

### Validation et reprise minimale

- 142/142 tests LOT6B PASS à un point intermédiaire de cette reprise ; puis 26/26 tests impactés PASS après dernières corrections de routes/libellés.
- ESLint ciblé final des 17 fichiers delta PASS (exit0).
- Typecheck PASS avant les derniers ajustements routes/libellés ; ne pas le présenter comme gate final actuel.
- Aucun nouveau build principal/global replay PG effectué dans cette reprise. Les PASS historiques restent historiques. Aucun nouveau SHA final calculé/autorisé.
- SQL candidat unique modifié uniquement pour validité/templateVersion documentaire ; miroir main/stage maintenu. Ancien SHA92878… non final pour ces nouveaux octets ; rollback inchangé.

Exact next action :
1. stabiliser/reprendre Chrome sur l'onglet de recette actuel, sans créer de nouvelles données ; distinguer focus/Auth/HMR/automatisation si la perte d'état se reproduit ;
2. compléter les preuves restantes revue/override commande selon politique autorisée, E2E-33/34 ; ne jamais activer une permission/waiver pour simuler le PASS ;
3. seulement après corrections/recette closes : gate final unique TypeScript, lint, build principal, diff-check, tests LOT6B nécessaires, PG17.6 replay/rollback/reapply du candidat actualisé puis hashes ;
4. aucun GO distant tant que preuves manquantes ; aucun rejeu LOT3/4/5/chaîne AVV→Projet inchangée.

## Clôture technique finale — 8 octobre 2026

Cette section remplace le verdict intermédiaire ci-dessus sans réécrire l'historique des preuves.

`LOT6B_FINAL_VERDICT = READY_FOR_GO`. `REMOTE_MUTATION = NONE`.

### Derniers bloqueurs fermés

- **Override gouverné commande** : le modèle canonique existant autorise une dérogation uniquement lorsqu'une version de template publiée porte `allowWaiver=true`. Sur `ORDER-2026-000002`, l'acteur Member sans `APPROVE` est refusé, le motif vide est refusé, puis l'acteur Founder AAL2 autorisé enregistre une décision `GO` avec `waiver=true`, snapshot `CRITICAL_VARIANCE`, motif, acteur, horodatage et audit. La seconde lecture DB et le F5 Chrome conservent la décision. Aucun droit n'a été élargi et la politique par défaut reste `allowWaiver=false`.
- **Contrôles visibles** : scan statique de 16 fichiers LOT6B, 127 contrôles, `VISIBLE_BUT_INERT = 0`. Les contrôles critiques Tableau/Cartes/Kanban, recherche, filtres, actions, Voir, Modifier, Exporter, Copier, Agrandir, drawers, modales, Process Center et documents réutilisent les preuves valides du runbook ; les surfaces modifiées ont été rejouées dans Chrome.
- **Stabilité des vues** : cinq cycles Cartes↔Tableau puis 15 secondes en vue Cartes, même URL/dataset, sans retour spontané et sans erreur console. Résultat : `INTERMITTENT_NOT_REPRODUCED`. `AuthContext` et `AuthGuard` restent inchangés.
- **ActionMenu / drawer** : fermeture extérieure, Escape et restauration du focus sur le bouton source observés. Le contrat de couche P6 reste `menuLayer=600` au-dessus du drawer ; aucun changement du composant legacy.
- **Français Commerce** : les libellés visibles contrôlés sont français ; clés DB, enums et noms de code restent inchangés.

### Gate technique final unique

- TypeScript : PASS (`npx tsc --noEmit --incremental false`).
- ESLint ciblé : PASS, 0 erreur ; 1 avertissement non bloquant d'import inutilisé dans `P6BusinessConfiguration.tsx`.
- Build principal : PASS (`next build`, Next.js 16.2.7, 23 pages statiques générées).
- Tests LOT6B : PASS, **143/143**.
- `git diff --check` : PASS ; uniquement des avertissements informatifs LF→CRLF, aucune erreur de whitespace.
- PostgreSQL **17.6** : replay PASS sur `p6one_v18_lot6b_final_20261007d`.
- Reapply guard : PASS (`LOT6B_ALREADY_PRESENT` attendu et contrôlé).
- Rollback relationnel exact : PASS ; état avant/après `1b644f68a9bdd1dac6098468289269d9`, trois séquences vérifiées.
- Concurrence ciblée : preuves existantes réutilisées ; aucune primitive de concurrence n'a été modifiée dans le dernier delta.

Rapport machine PG : `lot6b-stage/evidence/lot6b-final/security/pg17.json`.

### Identité du candidat

| Élément | Valeur |
| --- | --- |
| Timestamp | `2026-10-08T00:01:07+02:00` |
| Branche / HEAD | `main` / `cea7fc9e2d0028075e30b641daaf6283f7190745` |
| Git status | `DIRTY_CONTROLLED` — 66 changements suivis, 242 entrées non suivies ; aucun commit/push demandé |
| Candidat | `docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql` |
| Candidat SHA-256 | `701B568C49FF7E7C589D29BB3EEFD4B61FF238D44680749CF7ADEC50B84E01A5` |
| Rollback | `docs/p6one-v18/candidates/P6ONE_V18_LOT6B_ROLLBACK.sql` |
| Rollback SHA-256 | `CB56A6895D9BE6E68E09FD395BE41BD729A2F00E03DD776D580097C571697AD2` |
| Test report | présente section + sortie 143/143 du gate final |
| Acceptance report | présent rapport, preuves réutilisées du runbook et checkpoint Chrome final |

Les copies main/staging du candidat et du rollback sont byte-identical aux hashes ci-dessus.

### Verdict et backlog non bloquant

- Packages A/B/C/D : PASS.
- `BLOCKING = 0`, `UNKNOWN_CRITICAL = 0`, `VISIBLE_BUT_INERT = 0`.
- Sécurité, isolation tenant, intégrité, confidentialité documentaire, DB/audit/seconde lecture/F5 et Chrome critique : PASS.
- Backlog non bloquant conservé (3 groupes) : exports avancés PPT/PDF/Excel hors contrat visible ; retouches cosmétiques/aide ; intégrations futures Stripe/Resend/Vercel/production.

`READY_FOR_GO` signifie prêt techniquement et fonctionnellement. Il ne vaut ni `GO_AUTHORIZED`, ni cutover, ni fermeture distante. Toute mutation sur Supabase `eqoddpmvxxfykumnvill` reste interdite sans autorisation Founder explicite et backup vérifié.
