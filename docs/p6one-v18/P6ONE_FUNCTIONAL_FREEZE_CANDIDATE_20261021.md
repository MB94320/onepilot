# Fermeture fonctionnelle — HOME / ADMIN / COMMERCE / PROJECT / QUALITY

## Checkpoint final — TRUE E2E QA

**P6ONE_HOME_ADMIN_COMMERCE_PROJECT_QUALITY_TRUE_E2E_FREEZE_PASS**

- Périmètre : Accueil / Admin / Commerce / Projet / Qualité, QA uniquement.
- Registre différé :10/10PASS, PENDING_MFA=0, PENDING=0, FAIL=0.
- BLOCKER connu=0 ; MAJOR connu=0 dans ce périmètre revu.
- HEAD : `cea7fc9e2d0028075e30b641daaf6283f7190745`, working tree dirty conservé,
  aucun commit/push/deploy. Le gel porte sur les empreintes, pas un commit inventé.
  Inventaire final :80modifiés/stagés,5068untracked dont2624générés par le
  build dédié ; aucune suppression, caches/archives hors manifeste source.
- Hash candidat reconstruit969fichiers :
  `FC123A3F7567B6D1E3621F629DD6E78D8940E80F70D93B4A189E06914CAACF81`.
  Manifeste delta JSON : `CE7B284FAAB6F7EFDC9B84BEBAE4B0B7938E4AB2F9460E3F96A44AA722FC7609`.
- MFA : serveur/fixture acquis, Founder réenrôlé normalement et COMPLETED,
  anciennes sessions/facteur révoqués, droits inchangés, UI finale/F5 acquis.
  L'interaction Authenticator a été réalisée par le propriétaire ; aucun QR,
  seed, TOTP ou mot de passe n'est inclus dans les preuves.
- HOME_FINAL / ADMIN_GOLDEN_FINAL / COMMERCE_GOLDEN_FINAL /
  PROJECT_GOLDEN_FINAL / QUALITY_GOLDEN_FINAL = PASS, par acquis conservés
  et fermeture ciblée des seules réserves, pas nouvelle recette universelle.
- Gates :6contrats impactésPASS ; suites métier/MFA/SQL acquises conservées
  sans rejeu ; typecheck completPASS ; lint qualifiéPASS ; buildPASS ;
  diff-checkPASS ; dérive postbuild0sur969fichiers, nouveaux fichiers MFA
  sans blancs finaux. Aucun ancien contrat obsolète restauré.
- MINOR différés : affichages monétaires de synthèse arrondis à l'euro,
  centimes exacts conservés dans édition/export ; dette historique lint
  démontrée inchangée ; avertissements Git LF→CRLF non bloquants. Aucun de ces
  éléments n'est présenté comme une correction nouvelle ou une régression MFA.
- NOVA inchangée : clôture refusée/E1/action critique ; RETEX ne vaut pas GO.
- Port3000, production, droits/RLS/grants/claims et configuration des services
  intacts pendant cette fermeture. Sessions normales et fixtures QA autorisées
  sont les seules écritures de recette ; aucun reset/provisionnement relancé.

Le freeze QA n'est ni une promotion production, ni une certification de toutes
les fonctions futures de la plateforme. Les historiques PENDING plus bas sont
supersédés par le registre final et ses preuves concrètes. Lot arrêté ici.

### Gates finaux et références

| Gate | Résultat final |
|---|---|
| Targeted closure / legacy pertinents |47tests métier acquis,297base conservée ;6contrats Login/Proxy/panneau MFA directement impactésPASS6/6 sur cette passe |
| MFA tests / SQL pertinents |44tests MFA acquis +10du dernier delta inclus dans leur périmètre ; scripts credential acquis et SQL/fixtures réels inchangés, aucun rejeu destructif |
| TYPECHECK_FULL | PASS `npx tsc --noEmit --incremental false`, exit0 ; également TypeScript build34,3sPASS |
| LINT_NO_NEW_REGRESSION | PASS790fichiers ;364erreurs/60warnings préexistants ; signatures exactes ajoutées0/retirées0 ; raw ESLint exit1 expliqué |
| BUILD | PASS exit0 ; `.next-business-final`, compilation14,5s, TypeScript34,3s,26pages statiques ; QA3002 non arrêtée |
| GIT_DIFF_CHECK | PASS exit0, nouveaux fichiers MFA vérifiés aussi ; avertissements de normalisation CRLF distincts d'une erreur |
| SOURCE_MANIFEST_POSTBUILD | PASS969fichiers, zéro dérive ; caches, credentials privés et fichiers env exclus |

Rapports dans `qa-20261014` du workspace :
`build-true-e2e-freeze-20261021.log` SHA256
`77B755C99B435F5507F022139A2A11C143A949772C5830A7B9BB178383F1BFE8` ;
`lint-true-e2e-freeze-20261021.json` SHA256
`A6DF852997F9990F1CDCB105ED779978E3265E5769A969BFC3EFCB54C7F63072`.
Le manifeste delta référence le manifeste840acquis et permet la reconstruction
de la liste969complète. Les ajouts d'inventaire historiques ne sont pas des
migrations supplémentaires exécutées.
Ledger technique final : `qa-20261014/true-e2e-freeze-gates-20261021.json`,
dix verdicts nommésPASS, aucun pending, codes de retour et limites explicites.

### RAF synthétique jusqu'au lancement — aucun nouveau module commencé

1. **MFA production hardening final** : config production24h fail-closed,
   exercice recovery codes en environnement cible, désignation d'une seconde
   autorité indépendante via les mécanismes existants/assisted recovery,
   transport notifications/outbox, runbook opérateur et déploiement du garde.
   Ne pas reconstruire l'architecture Recovery ni rejouer le bootstrap QA.
2. **Ressources/RH → Finance → Documents/GED → Pilotage → IA** : pour chaque lot,
   audit statique, matrice des manques, fix transverse, tests ciblés, E2E
   représentatif, gates finaux uniques. Happy/failure/recovery/permission/empty/
   F5-session pour chaque workflow critique ; réutiliser les preuves inchangées.
3. **Platform TRUE E2E global** : continuité inter-modules, données canoniques,
   facturation/temps/réel justifiés ; aucune donnée absente transformée en succès.
4. **Production readiness** : revue sécurité et MFA environnement cible,
   backup/restore, exploitation, performance et observabilité, gestion incidents,
   périmètre release propre/allowlist hors caches/archives et décision de mise
   en production explicite. Aucun cutover implicite par ce document.
5. **Billing & Identity / Stripe → Déploiement SaaS → Site public / Go-to-market** :
   parcours paiement/identité et exceptions, recette préproduction, déploiement
   autorisé, offres et preuves commerciales réelles. Pas de lancement revendiqué
   avant ces gates.

Prochain chantier : MFA production hardening final, sur autorisation/périmètre
de la prochaine reprise. Ne pas rouvrir le gel métier pour du polish MINOR.

## Reprise courante après MFA — preuves non rejouées

### Exécution des preuves différées — dix preuves fermées

HEAD de référence : `cea7fc9e2d0028075e30b641daaf6283f7190745` ; les
modifications locales du candidat ne sont pas prétendues committées. Cette
reprise n'a modifié que la documentation, pas le code produit, les droits ou
l'infrastructure. Les nouveaux objets ci-dessous sont des fixtures QA autorisées,
hors NOVA ; ils ne représentent aucun engagement commercial réel.

**10/10 PASS, 0 PENDING, 0 FAIL** dans le registre différé. Connexion normale
Inès Mareuil réussie avec le credential existant du provisionnement synthétique
QA, consommé en mémoire dans le formulaire3002, sans affichage ni nouvelle
copie du secret. Aucun provisionnement relancé, reset ou changement Auth.
Les trois premières exécutions Livrable sont maintenant acquises. La fin du build
et du diff-check est consignée dans le checkpoint final en tête de ce document.

Registre canonique des dix preuves (les anciennes variantes `_UI` et
`_F5_PERSISTENCE` désignent ces mêmes preuves, pas des cas à rejouer) :

| PROOF_ID | OBJECT / SCOPE | STATUS | LAST_PROVEN_COMMIT/HASH | FILES_DEPENDENCY | TEST/E2E_REFERENCE | REPLAY_REQUIRED | REASON |
|---|---|---|---|---|---|---|---|
| DELIVERABLE_WBS_LINK_SAVE | Livrable QA DELIVERABLE-2026-000005, lien WBS | PASS | L/M/A ci-dessous | QualityDeliverableContext, ProjectEntityForm, mutations Projet, autorité métier existante | Lot de qualification→Étude des exigences, Save réel Inès ; relecture après F5 | NO | Aucun changement source après preuve |
| DELIVERABLE_MILESTONE_LINK_SAVE | Même fixture, lien jalon | PASS | L/M/A | Mêmes fichiers + project_milestones | Aucun→jalon QA a78a091c→Aucun ; deux Save réels et audits | NO | Fixture minimale autorisée, pas NOVA ; aucun grant ajouté |
| DELIVERABLE_LINK_F5 | Reopen/F5 des nouveaux liens | PASS | L/M/A | Même source et modèle de liens | Détail et édition après F5 montrent les deux liens ; restauration puis F5 conforme | NO | Comparaison31champs, seule différence finale updated_at |
| COMMERCE_FIELD_COVERAGE_COMPLETE | Seulement cellules PM du tableau Commerce ci-dessous | PASS | HEAD ci-dessus + B/T/S | P6BusinessWorkspace, P6OrganizationContactForm, ThirdPartiesWorkspace, P6CommercialDocuments et command existants | Quatre fixtures, huit commandes réelles, table/détail/édition/F5, CSV réels | NO | Aucun delta produit après preuve ; pas certification de tout le CRM |
| COMMERCE_AMOUNT_EMPTY_NOT_ZERO | OPP-2026-000003 | PASS | B | P6BusinessWorkspace / parseur montant existant | Vide refusé ; zéro saisi Save puis réouvert à0 | NO | Aucun nouveau Save0à refaire |
| COMMERCE_AMOUNT_DECIMAL | Même fixture | PASS | B | Même chemin UI/API existant |1250.75Save, F5, édition exacte, CSV1250.75 | NO | Aucun arrondi de persistance ; table/détail en euros entiers selon format existant |
| COMMERCE_CONTACT_STATUS | Contact QA03851aef | PASS | T/S | Formulaire Contact, projection/badge/export canoniques | ACTIVE→SUSPENDED, Save/F5/détail et CSV « Suspendu » | NO | Aucun statut absent inventé ; garde inconnu déjà testé conservé |
| CONFIG_PUBLICATION_EXISTING_AUTHORITY | QUALITY_APPROVAL V1→V2 | PASS | C | P6BusinessConfiguration / commande PUBLISH_GATE_TEMPLATE existante | Session Founder réelle, version2, critères/seuils inchangés | NO | Ne pas publierV3 |
| CONFIG_PUBLICATION_F5 | Même version2 | PASS | C | Même projection versionnée | Rechargement Chrome puis configuration réouverte : version2 | NO | Pas de second F5 équivalent |
| CONFIG_PUBLICATION_AUDIT | Même commande | PASS | C | p6one_delivery.commands |17:24:44.39601Z, acteur Founder réel, motif exact consigné plus bas | NO | Trace réelle lue, pas audit déduit du bouton |

Empreintes SHA256 des dépendances principales relues à ce checkpoint :

- B `src/components/p6/P6BusinessWorkspace.tsx` : `0B336F52823F99C357728FC45AF05FA8CD0D3A32E57DCC051A5AAA82FB506A22`.
- T `src/components/p6/P6OrganizationContactForm.tsx` : `E28730A62024FE906613AEAD67EABB60E9DFF5933A5B9882AB4EA81D82305FE2`.
- S `src/components/commerce/ThirdPartiesWorkspace.tsx` : `73DED0D49CD465A76EA05478E14F6804EC2F66CB1EFC1021795BFFDC9984AF7A`.
- C `src/components/p6/P6BusinessConfiguration.tsx` : `C61B4D4445A3AB4D09606C994E865EB9197C5ED11B376BC69B320F702CD9A113`.
- L `src/components/quality/QualityDeliverableContext.tsx` : `6B8D83E180AA5F1F6E6F2210747D39FFAB1A9B6E2972DB23B601517A7270AE4F`.
- M `src/components/projects/ProjectEntityForm.tsx` : `2860E15E3271E9AC95382AFD92BB90CCFA6A80151C52BAF140F2490B829BCB16`.
- A `src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts` : `819CB7B4C6FA021FA96021817DD84385CE31F0601AFD6C5438F698348554AE30`.

Ces empreintes complètent le manifeste candidat, elles ne remplacent pas les
dépendances transverses : un changement pertinent de table/formulaire/API/RPC,
autorisation ou modèle doit invalider explicitement la preuve impactée. Aucun
de ces changements n'a été fait dans cette reprise.

### Commerce — exécution des seules cellules différées

Les8commandes ci-dessous ont chacune une trace réelle dans
`p6one_delivery.commands` sous la session normale, sans double soumission :

| Objet QA | CREATE / avant | UPDATE / après | Preuve persistance et projections |
|---|---|---|---|
| Organisation699f7a24-d506-49cb-aa1e-fee3270282fe | QA contrôle champs Tiers, nom commercialV1, Prospect+Partenaire, identifiant/TVA explicitement QA, adresse QA,00000/Ville QA/Région QA/FR, email exemple.invalid, téléphone de contrôle, ACTIVE | Nom révisé/V2, Prospect+Prestataire, QA-NON-LEGAL-V2 / QA-NON-TVA-V2, adresse révisée,00001/Ville QA révisée/Région QA révisée/BE, email/téléphone révisés, PENDING | Save, F5, toutes valeurs dans détail ; CSV des seules colonnes prévues ; champs non prévus export restent « — » |
| Contact03851aef-2952-42cc-a6d2-d36ad6bf5dce | Nom QA, Atelier Boréal par ID, fonction QA, qa-contact@example.invalid,0000000000, ACTIVE | Nom/fonction révisés, Forges du Rhône par ID, qa-contact-edit@example.invalid,0000000001, SUSPENDED | Save, F5, table et détail identiques ; CSV vérifié avec « Suspendu » |
| Opportunitéfea464e8-d04f-4198-96c5-618e2e962418 / OPP-2026-000003 | Vide refusé, puis0explicite ; coût500.25/probabilité25/date30/11/EUR, source Atelier Boréal |1250.75/coût600.50/probabilité35/date01/12, titre/description révisés, En attente/Proposition ; source immuable conservée | Save, détail, F5, édition exacte et CSV dédié avec montant/devise séparés ; aucun gain/accord inventé |
| Devisc66a20dc-3cd3-4858-96c9-43a6b0e54c4d / QUOTE-2026-000004 | Titre QA, source Atelier Boréal, lien OPP-000003,1250.75, émission21/10, validité30/11 | Titre révisé,1500.25, émission22/10, validité15/12 ; type/source/opportunité verrouillés selon contrat | Save, F5, détail, relecture DB exacte ; CSV1500.25. Aucun chiffrage/PTF/accord/publication client rejoué |

Motifs QA de création et révision conservés dans les8traces : CREATE_OPPORTUNITY
17:26:28Z ; UPDATE_OPPORTUNITY18:29:03Z ; CREATE_ORGANIZATION18:30:55Z ;
UPDATE_ORGANIZATION18:31:45Z ; CREATE_CONTACT18:32:37Z ; UPDATE_CONTACT18:33:11Z ;
CREATE_COMMERCIAL_DOCUMENT18:34:57Z ; UPDATE_COMMERCIAL_DOCUMENT18:35:40Z.
Le formulaire et le journal, pas une mutation SQL directe, ont créé ces données.

Exports réels conservés dans `C:/Users/moham/Downloads/` :

| Fichier | SHA256 |
|---|---|
| p6one-contacts_2026-10-21.csv |7F74F45E24E18B6F0863E8E97D5488D51DC576EE7D00A3633FB08B49551D7030|
| p6one-organisations_2026-10-21.csv |7234F73823D0B28B99368E7F87C9B959E5B24357D0581184719A2EAFC9A44F37|
| p6one-commerce_2026-10-21.csv |6D0488CE064312726F9CDFDFFA3642E8EE994E2717BBA5BE5F3DF8D9AA7F8FEF|
| p6one-documents-commerciaux_2026-10-21.csv |BB9DBFCFC44709C462E7E8A4DD152E04598C597E1F9A4A5D8D1E0010CDE9EC05|

Seules les lignes de contrôle ont été inspectées ; le périmètre exporté est
annoncé par l'UI et reste gouverné par le contrat existant. Aucun export
Exigences/Affectations/Réserves n'est réactivé. Captures sans secret :
`commerce-amount-empty-refused-20261021.png`, `commerce-decimal-f5-20261021.png`,
`contact-status-detail-f5-20261021.png` dans le dossier de preuves visuelles connu.

### Historique du point de connexion — maintenant résolu sans intervention humaine

Inventaire Chrome QA : un seul onglet, session Founder ; aucune autre session
métier disponible. Le compte existant Inès Mareuil,
`ines.mareuil@asteria-industries.example`, est déjà référencé par les recettes
métier antérieures. Connexion normale préparée sur3002, identifiant renseigné,
pas d'autoremplissage du mot de passe à ce premier arrêt. Le propriétaire ne
connaissait pas ce mot de passe et a ensuite explicitement autorisé la recherche
de sa source QA prévue et son utilisation dans la connexion normale.
Source identifiée par `scripts/p6one-v18-lot1-provision.ps1`, sans exécuter ce
script : fichier privé `synthetic-user-credentials.json`, unique entrée email
exacte parmi10fixtures. Aucun secret affiché, copié dans le dépôt ou communiqué.
Connexion normale réussie : « Inès Mareuil — Administrateur », puis édition
Livrable autorisée sans simulation ni modification de droits.

### Livrable — preuve réelle des liens et restauration

Fixture `f2df0690-0f3f-403d-9f90-fe1238517e3a`, projet de contrôle
`4120c2a8-dd88-4800-8c9e-ca65771f61e3`, organisation ASTERIA existante.
Les31champs de la ligne initiale ont été capturés en mémoire avant écriture.

Jalon minimal nécessaire, créé par l'UI Timeline sous Inès :
`a78a091c-93ec-43c0-b157-72c04a0cc88f`, code `QA-JAL-LINK-20261021`,
« QA contrôle lien Livrable — 20261021 », planifié30/10/2026, description
explicitement synthétique, aucun réel/acceptation. Un seul jalon est disponible :
modification vers un second jalon = N/A, sans créer un remplissage inutile.

1. WBS `a6b60000-0000-4000-8000-000000000010` Lot de qualification →
   `a6b60000-0000-4000-8000-000000000011` Étude des exigences ; jalon null→QA.
2. Save réel ; seules différences DB : task_id, milestone_id, updated_at.
3. F5, détail puis édition relus : mêmes deux liens, référence/type/statut/date,
   description/critères et données réelles inchangés.
4. Retrait jalon et retour tâche initiale, Save réel, nouveau F5/détail conforme.
5. Comparaison finale des31champs : seul updated_at diffère de l'état initial.

Deux événements `public.project_audit_events` action update, acteur réel
`bbd4e1cb-208d-430e-ab55-d4f278da415c` (Inès). Chaque événement ne change que
milestone_id/task_id/updated_at ; avant/après exacts dans le journal existant.
Pas de Save WBS, changement de tâche, baseline ou moteur transactionnel.
Le jalon QA de contrôle reste conservé sans lien final pour traçabilité ;
aucune suppression d'une preuve utile ni mutation NOVA.

Captures : `deliverable-links-save-f5-20261021.png` (viewport réel1280×551,
bas du détail partiellement hors champ) et
`deliverable-links-editor-reopen-f5-20261021.png` (les deux sélecteurs relus),
dans le dossier de preuves visuelles. Les libellés complets sont aussi acquis
dans l'arbre d'accessibilité ; aucune fausse nouvelle preuve responsive.

### Exécution des gates finaux — sans rejeu acquis

Analyse d'impact : les840sources du candidat sont conservées. Seuls3fichiers
déjà couverts ont changé : Login, MfaSecurityPanel, Proxy ; nouvelles surfaces
Recovery/API/lib et SQL MFA du lot autorisé. Aucun changement des primitives
métier, WBS/RACI/flèche Audit/export ou NOVA. Extension d'inventaire969fichiers,
incluant des migrations historiques absentes du manifeste initial ; leur
absence de ce manifeste n'est PAS une preuve de nouveau delta SQL.
Manifeste chaîné `qa-20261014/source-true-e2e-freeze-delta-20261021.json` + base
840, empreinte reconstruite `FC123A3F7567B6D1E3621F629DD6E78D8940E80F70D93B4A189E06914CAACF81`.

- Six contrats directement impactés Login/Proxy/panneau MFA : PASS6/6, zéro échec.
- Suites métier47/297, MFA44+dernier delta10, credential et SQL/runtime déjà PASS :
  conservées sans rejeu, sources couvertes inchangées depuis leurs contrôles.
- TYPECHECK_FULL : PASS, `npx tsc --noEmit --incremental false`, exit0.
- Lint final :790fichiers,364erreurs/60warnings ; comparaison exacte des signatures
  (fichier/règle/sévérité/message/positions/type de nœud) au rapport candidat :
  zéro ajout, zéro retrait. LINT_NO_NEW_REGRESSION=PASS, raw ESLint exit1 historique.
- BUILD : PASS exit0, `P6ONE_FINAL_BUILD=1 npm run build`, dist indépendant
  `.next-business-final`, log `build-true-e2e-freeze-20261021.log`.
- Diff-check final : PASS ; zéro dérive source après build.

Inventaire avant build :80entrées modifiées/stagées et4969untracked, dont2525
fichiers générés `.next-business-final` ; autres sources/archives/preuves locales
préexistantes conservées. Aucun commit/push/ZIP ni cache embarqué dans le manifeste
source ; aucune suppression ou nettoyage aveugle des changements utilisateur.

BLOCKER produit reproduit=0 ; MAJOR produit reproduit=0 à ce checkpoint,
preuves différées ouvertes=0 ; verdict final en tête du document.
MFA/Login/Proxy/SQL du lot Recovery sont
le périmètre technique nouveau par rapport au candidat ; les modules métier
inchangés ne justifient aucun rejeu WBS/RACI/NOVA ni revue visuelle globale.

Recovery Founder terminé : serveur COMPLETED, nouveau facteur vérifié,
ancien facteur/anciennes sessions absents, habilitations inchangées ; UI
« Accès rétabli » et F5 PASS. Voir la consolidation MFA en tête de son document.

Publication normale Founder : QUALITY_APPROVAL V1→V2, critères et seuils
identiques. Version2 relue dans Chrome après F5. Journal réel
`p6one_delivery.commands`, `PUBLISH_GATE_TEMPLATE`, 17:24:44.39601Z,
acteur égal au Founder récupéré, motif « QA contrôle publication Founder
20261021 — contenu et seuils inchangés ; versions et décisions historiques
préservées. ». CONFIG_PUBLICATION_EXISTING_AUTHORITY / F5 / AUDIT = PASS.
Aucune V3 à créer ; aucune décision/revue historique modifiée.

Commerce : fixture dédiée hors NOVA OPP-2026-000003,
`fea464e8-d04f-4198-96c5-618e2e962418`. CREATE avec montant vide refusé par
formulaire ; zéro explicite sauvegardé et relu en édition. UPDATE à1250.75,
coût600.50, probabilité35, échéance01/12/2026, titre/description QA révisés,
statut En attente / étape Proposition. Save, détail, F5 et formulaire relu
avec1250.75 exact acquis ; source organisation verrouillée préservée.
Table/détail monétaires arrondissent à l'euro, édition conserve les centimes.
Ne pas confondre cette preuve avec la couverture des autres objets Commerce.

Livrable DELIVERABLE-2026-000005 : lecture autorisée, Modifier désactivé
dans la session Founder réelle (droits Qualité ET édition Projet requis).
Comportement de sécurité conservé. Save des liens encore PENDING, désormais
cause autorité métier disponible et non recovery MFA. Aucun grant/RLS changé,
aucune simulation de rôle, aucun nouveau brouillon sauvegardé.

Les registres plus bas conservent l'historique PENDING_MFA ; seuls les cas
explicitement fermés ci-dessus sont acquis. TRUE E2E non encore attribué.

## Historique du delta MFA — candidat métier conservé, TRUE E2E différé

Point de reprise : Founder QA ancien facteur et anciennes sessions révoqués
via workflow autorisé ; état REENROLLMENT_REQUIRED, droits inchangés et
quarantaine active. Une connexion normale est nécessaire dans Chrome QA
avant affichage du nouveau QR ; mot de passe non autorempli, aucun secret lu.
Les preuves métier restent PENDING_MFA jusqu'au nouvel enrôlement vérifié.

Dernière décision propriétaire : récupération Founder QA autorisée avec réserve
UI explicitement acceptée. Demande bc9091da-397b-400c-86c9-4dd8f24a9f29 en cours,
quarantaine/délai cinq minutes effectifs ; droits inchangés. Les mentions
« aucune mutation Founder/autorisations0 » plus bas sont historiques, pas l'état
courant. Fin MFA et preuves métier restent non certifiées tant qu'incomplètes.

Dernière mise à jour : Auth QA TOTP activé selon exception exacte, aucune
modification production/port3000/droits métier. Recettes API sur fixtures
non-Founder PASS, y compris restauration, refus ancien token, codes de secours,
audit/outbox et concurrence. Voir le début de `P6ONE_MFA_ACCOUNT_RECOVERY_V1.md`.
Smoke Chrome Recovery+F5 acquis ; parcours Chrome intégral QR/TOTP non vérifié.
Pas de PASS E2E intégral ni de mutation Founder ; autorisations bootstrap0.
Les preuves Livrable/Commerce/publication restent PENDING_MFA et ne sont pas rejouées.
Les mentions de TOTP désactivé plus bas décrivent l'arrêt historique maintenant résolu.

Le chantier obligatoire MFA modifie Login/Proxy et ajoute les surfaces Recovery,
son API serveur et le modèle transactionnel QA. Les anciennes empreintes du
candidat ne constituent pas une validation de ces nouveaux deltas Auth.
Les modules métier, WBS/RACI/flèche Audit et preuves stables ne sont pas rejoués.

Nouveaux contrôles ciblés : 10 tests de contrat PASS, typecheck MFA PASS, lint MFA
PASS. Migration QA répétée en ROLLBACK puis appliquée avec vérification des ACL,
rôles/grants/RLS/policies existants inchangés. Pas de gate global/build rejoué
avant stabilisation et recette du delta MFA.

BLOCKER MFA reproduit : enrôlement TOTP interdit par le fournisseur QA (HTTP422,
`mfa_totp_enroll_not_enabled` ; ENROLL=false et VERIFY=false). Aucune révocation,
aucune demande recovery ni autorisation Founder. Exception de configuration
du seul Auth QA attendue, pas de contournement.

Les preuves Livrable / Commerce / publication Founder restent PENDING_MFA.
Le candidat fonctionnel historique reste conservé, mais aucun TRUE E2E ni
MFA_RECOVERY_PRODUCTION_READY n'est attribué à ce nouveau périmètre non recetté.

Décision utilisateur du 21/10/2026 : aucune nouvelle boucle Auth/MFA/infra,
aucune demande de reconnexion. Acquis conservés. Ce document distingue le
candidat fonctionnel de la certification TRUE E2E.

Verdict du21/10/2026 :
**P6ONE_HOME_ADMIN_COMMERCE_PROJECT_QUALITY_FUNCTIONAL_FREEZE_CANDIDATE_PASS**.
Rebuild du dernier correctif HTML décimal terminé PASS ; manifeste final sans dérive.

**TRUE E2E NON ATTRIBUÉ** : les preuves PENDING_MFA ci-dessous restent ouvertes.
Ce verdict n'est ni une autorisation de production ni une certification CRUD
globale. Aucun BLOCKER connu ni MAJOR produit hors MFA ne reste ouvert dans le
périmètre revu ; les contrôles interactifs non exécutés restent explicitement
des réserves, pas une démonstration d'absence universelle d'anomalie.

## Périmètre de cette reprise

- Aucune commande gateway, conteneur, Auth, clé, DB, RBAC/RLS ou production.
- Aucun navigateur ouvert/reconnecté pour contourner une session MFA.
- Aucun rejeu de WBS transactionnel, SQL cross-tenant, numérotation ou RACI.
- Aucun changement de géométrie Audit, primitives graphiques/table/export,
  Sidebar, permissions ou moteur de calcul OTD/DoD.
- Les preuves manquantes nécessitant la session normale sont `PENDING_MFA`,
  sans les confondre avec une anomalie produit reproduite ou un PASS.

## Derniers écarts produit corrigés localement

### Commerce — montant vide transformé en zéro

Source réelle : `P6BusinessWorkspace` envoyait
`amount:fields.amount?Number(fields.amount):0`. La colonne canonique existante
`estimated_revenue` est numérique NOT NULL ; les contrats SQL historiques
contiennent un défaut0. Pas de nouvelle valeur inconnue/null inventée dans ce
modèle ni de réécriture des montants historiques.

Correction bornée au parcours produit UI/API : saisie numérique explicite,
champ requis et raison métier claire si vide. Parseur commun, zéro explicite
accepté, absence/null/whitespace refusés avant RPC. API CREATE exige le montant ;
UPDATE ne l'exige que si la clé est présente, préservant les mises à jour
partielles et les commandes post-mortem/issue qui ne changent pas l'économie.
Aucune fonction SQL/RPC, règle de grant ou donnée persistée modifiée. Le pas HTML
des champs amount/estimatedCost accepte les fractions sans assouplir la probabilité
entière ; le formulaire natif ne bloque plus1250,75avec un pas entier implicite.
La preuve
nouvelle porte sur UI/API, pas sur une modification du défaut SQL historique.

### Commerce — statut Contact non exposé

Le statut canonique était déjà chargé et transmis, mais absent du registre,
des cartes, des contacts liés à une organisation et du détail Contact.
Il devient une colonne indépendante triable/filtrable/exportée selon le contrat
existant, plus un badge dans les cartes et le détail. Même sémantique partagée ;
source absente/inconnue = Non renseigné neutre, jamais Actif présumé. Aucun
nouveau fetch, master, état React dérivé ou droit d'export ajouté.

## Inventaire statique unique du contexte F5

Revue du code actif, pas une nouvelle recette Chrome ni un rejeu d'une preuve F5.

| Surface active | Contexte utile / mécanisme | État local intentionnel non persisté |
|---|---|---|
| Accueil `P6HomeWorkspace` | Organisation/route, liens vers dossiers autorisés, historique de navigation existant | Aucun filtre métier à reconstituer ; pas de KPI exécutif ajouté |
| Admin `AdminRoute` → `AdminWorkspace` | Scope/section/page par route ; table `contextKey=admin-${section}` | Drawer détail et comparateur ouverts/fermés |
| Commerce workflow `P6BusinessWorkspace` | `useWorkspaceQuery(section)`, `business-entities`, `business-reviews`, liens reviewId/postMortemId | Brouillons, motif, modal, requête en cours |
| Organisations/Contacts | entityView/partyRole dans URL ; tables organizations/contacts isolées | Sélection de détail et formulaire |
| Offres/Commandes `P6CommercialDocuments` | documentKind/type/documentId ; table commercial-documents | Édition, preuve d'accord, formulaire PTF/chiffrage |
| Commerce cockpit/analyses/prévisions | Hook URL commun, table/graph context déjà acquis | Hover et interactions transitoires |
| Projet portefeuille/planning | readPlanningWorkspace + project query ; WBS/Gantt/critique, projet, filtres, recherche, échelle/critique | Éditeur tâche, panneau temporaire ; moteur WBS inchangé |
| Projet360 | projectDetailQuery/readProjectDetailContext, section/recherche/statut/dates | Drawer/modification, sélection pour détail |
| Qualité registre Actions/Risques/NC/Livrables | Projections actives OperationalModulePage + contexte partagé existant | Formulaires et dialogues |
| Audit central | pageView/auditId/view/themeId/questionId + table audit-register | Créer/Modifier ouverts ; aucun état réponse persisté dans URL |
| Procédures & preuves | useWorkspaceQuery + table quality-documents | Document sélectionné |

Les composants anciens AdministrationModulePage/AdminSaasControlPlane/AdminUsersPage
ne sont pas substitués au chemin Golden `AdminRoute` pour conclure à une
régression F5 des routes actives. Les états locaux hover/focus/modal ne deviennent
pas des paramètres d'URL. Les contextKey existants des documents et revues ont
été retrouvés : aucune seconde migration de leurs tables.

## Revue transverse BLOCKER / MAJOR — statique et preuves conservées

| Domaine | Vérification bornée / acquis conservés | Limite honnête |
|---|---|---|
| Accueil | Sources permission-filtrées, Commerce/Projet indépendants en Query ; enrichissement Project après IDs autorisés ; point d'entrée, pas Pilotage | Smoke visuel/runtime/F5 acquis conservé, pas de nouvelle mesure de performance |
| Admin | Golden actif ; métriques null → Non disponible ; accès/projections et contexte serveur inchangés | Publication Founder PENDING_MFA |
| Commerce | Correction des deux écarts ci-dessus ; stage/status/outcome distincts ; carte/copy/F5 acquis inchangés | Sauvegardes champ par champ et nouveaux rendus PENDING_MFA |
| Projet | Baselines/OTD/DoD et calendrier canonique inchangés ; clôture/refus et projections Finance conservés | Nouveau Save des liens Livrable PENDING_MFA |
| Qualité | Sources canoniques, absence≠conformité, efficacité≠clôture ; RACI/flèche/audits signés inchangés | Aucun nouveau résultat industriel ou preuve fabriqué |
| Analytics | `.p6-analytics-grid` intrinsèque : min510px, max2 ; cartes impaires pleine largeur ; pas de modification nécessaire | Grilles3 restantes = KPI/entités/formulaires, pas3grandes analyses |
| Graphiques | P6ChartCard/Composition/Plot : lecture exacte statique, légende basse, valeurs absentes neutres, labels/unités ; APP_EXPANDED même DOM | Pas de nouvelle capture ; captures100% acquises restent au manifeste avec leurs vraies dimensions |
| Exports | Réserves/Exigences/Affectations : exceptions READ≠COPY/EXPORT conservées ; nouveau statut Contact dans les colonnes existantes | Aucun droit déduit de READ ; tester export Contact seulement si autorisé |
| Accessibilité | Erreur de montant aria-invalid/describedby ; badges texte+couleur ; focus/clavier APP_EXPANDED existants | Nouveau rendu Contact desktop/mobile PENDING_MFA, pas de faux PASS visuel |
| Performance/React | Helpers purs, aucune requête/effet ajouté, aucun nouvel état dérivé ; valeurs calculées au rendu | Pas de benchmark inventé ni réarchitecture |

NOVA : consolidation acquise conservée, Clôture refusée, E1/action critique,
RETEX validé≠GO. Aucune relecture ni mutation rejouée ici.

## Historique — registre initial des preuves PENDING_MFA

Cause commune : session interactive QA normale actuellement indisponible à cause
du MFA, selon la décision utilisateur. Aucune demande de reconnexion répétée.
Ces cas utilisent uniquement des fixtures QA hors NOVA et les autorités existantes.

| ID / objet | Preuve manquante | Impact | Preuve déjà disponible | Test après MFA V1 |
|---|---|---|---|---|
| DELIVERABLE_WBS_LINK_SAVE_UI | Save réel nouveau lien WBS du livrable DELIVERABLE-2026-000005 | Persistance UI non certifiée | Sélecteur/tâches relus ; contrat tenant/UUID ; ancien brouillon abandonné | Save sur autre WBS du même projet, relecture détail |
| DELIVERABLE_MILESTONE_LINK_SAVE_UI | Ajout/modification/retrait d'un jalon QA accessible | Persistance liaison non certifiée | Formulaire et validation serveur présents ; aucun jalon proposé sous ancienne session | Fixture jalon minimale si autorisée et nécessaire ; Save add/remove, garder tous autres champs |
| DELIVERABLE_LINKS_F5_PERSISTENCE | F5 et audit après ces nouveaux Save | Certification E2E des liens suspendue | État initial JSON et historique acquis conservés | Recharger, comparer champs et audit ; restaurer liens initiaux selon recette |
| COMMERCE_FIELD_SAVE_F5 | Champs détaillés dans matrice ci-dessous | Couverture métier E2E non certifiée | Mapping source UI/payload/projection ; recettes antérieures PASS intactes | Ne saisir que les champs encore non prouvés ; Save/F5/détail/audit selon modèle |
| OPPORTUNITY_AMOUNT_UI | Vide refusé / zéro explicite / montant positif dans formulaire puis Save/F5 | Nouvelle correction non prouvée en session réelle | Nouveaux tests du parseur/API/formulaire | Contrôler erreur sans Save ; Save0explicite et montant positif sur fixture QA, audit/F5 |
| CONTACT_STATUS_UI_EXPORT | Nouveau badge/colonne/détail et export si autorisé | Nouveau rendu et extraction visible non certifiés | Statut déjà raccordé par IDs ; tests de sémantique/présence des surfaces | Vérifier Actif/Suspendu/absent, tri/filtre, mobile/card/détail/export sous droit existant |
| CONFIG_PUBLICATION_EXISTING_AUTHORITY | Publication par Founder réellement authentifié | TRUE E2E configuration suspendu, pas FAIL produit | Refus non-Founder acquis ; restriction UI Founder-only | Publier version QA, statut/version/audit ; pas d'autorité ajoutée |
| CONFIG_PUBLICATION_F5_PERSISTENCE / CONFIG_PUBLICATION_AUDIT | Relecture version et trace après publication | Historisation de ce nouveau cas non certifiée | Modèle versionné/contrats existants | F5 et audit de la nouvelle version, aucune réécriture NOVA |

MFA V1 est MAJOR production readiness, exclu du compte des MAJOR du produit
métier pour le seul candidat fonctionnel selon décision utilisateur. Cela ne
rend pas le produit production-ready et n'autorise pas un TRUE_E2E_PASS.

## Historique — matrice Commerce des champs alors non certifiés

Il s'agit de disponibilité **statique**, pas d'un PASS interactif.
S=source UI présente ; D=détail secondaire plutôt que colonne essentielle ;
L=verrouillé en édition par contrat ; V=export du périmètre/colonnes visibles
uniquement si droit existant ; E=colonne d'export dédiée existante Opportunité ;
PM=**PENDING_MFA** pour Save/F5 et comparaison UI/runtime restant à acquérir.
Motif est un champ audit, pas une colonne métier à exporter implicitement.

| Objet | Champ | TABLE | DETAIL | CREATE | EDIT | SAVE/F5 | EXPORT |
|---|---|---|---|---|---|---|---|
| Organisation | Raison sociale | S | S | S | S | PM | V |
| Organisation | Nom commercial | D | S | S | S | PM | — |
| Organisation | Types | S | S | S | S | PM | V |
| Organisation | Identifiant légal | D | S | S | S | PM | — |
| Organisation | TVA | D | S | S | S | PM | — |
| Organisation | Adresse | D | S | S | S | PM | — |
| Organisation | Code postal | D | S | S | S | PM | — |
| Organisation | Ville | S | S | S | S | PM | V |
| Organisation | Région | D | S | S | S | PM | — |
| Organisation | Pays ISO | S | S | S | S | PM | V |
| Organisation | E-mail | D | S | S | S | PM | — |
| Organisation | Téléphone | D | S | S | S | PM | — |
| Organisation | Statut | S | S | S | S | PM | V |
| Organisation | Motif | — | Audit | S | S | PM | — |
| Contact | Nom affiché | S | S | S | S | PM | V |
| Contact | Organisation par ID | S | S | S | S | PM | V |
| Contact | Fonction | S | S | S | S | PM | V |
| Contact | E-mail | S | S | S | S | PM | V |
| Contact | Téléphone | S | S | S | S | PM | V |
| Contact | Statut | S nouveau | S nouveau | S | S | PM | V nouveau |
| Contact | Motif | — | Audit | S | S | PM | — |
| Opportunité | Titre | S | S | S | S | PM | E |
| Opportunité | Description | D | S | S | S | PM | E |
| Opportunité | Organisation source | S | S | S | L | PM | E |
| Opportunité | Montant estimé | S | S | S explicite | S explicite | PM | E |
| Opportunité | Coût estimé | D | S | S | S | PM | E |
| Opportunité | Probabilité | S | S | S | S | PM | E |
| Opportunité | Échéance | S | S | S | S | PM | E |
| Opportunité | Devise | S montant | S montant | S | Selon V2 | PM | E séparée |
| Opportunité | Étape | S | S | Qualification initiale | Selon V2 | PM | E |
| Opportunité | Statut | S | S | Actif initial | Selon V2 | PM | E |
| Opportunité | Motif | — | Audit | S | S | PM | — |
| Document commercial | Type | S | En-tête | S | L | PM | V |
| Document commercial | Titre | S | En-tête | S | S | PM | V |
| Document commercial | Organisation | S | S | S | L | PM | V |
| Document commercial | Opportunité | D via formulaire | Formulaire lié | S | Selon contrat | PM | — |
| Document commercial | Montant | S | S | S requis | S | PM | V |
| Document commercial | Émission | S | S | S requis | S | PM | V |
| Document commercial | Validité | D | S | S | S | PM | — |
| Document commercial | Motif | — | Audit | S | S | PM | — |

Pas de nouvelle certification des références, acceptations client, Gate/PTF,
Costing ou Handover déjà PASS. Les états dérivés/figés ne deviennent pas des
champs libres. Cette matrice n'étend aucun droit d'extraction et n'exige pas
40colonnes visibles. Un « — » est une absence de projection dans ce contrat,
pas une preuve runtime différée artificiellement par MFA.

Catalogue Procédures & preuves : scénario de lecture vide déjà acquis ; aucun
catalogue peuplé fictif ni nouveau master Documents exigé dans ce lot. L'édition
du catalogue appartient au module Documents, pas à la projection Qualité.

## Gates de sortie

Les processus ci-dessous sont terminés : une passe typecheck/lint/build après
stabilisation, puis un test/lint ciblé et un rebuild strictement nécessaires
après découverte du défaut HTML décimal. Le premier build n'a pas été substitué
au build du dernier code. Pas de second full lint ou de rejeu des297tests.

| Gate | Verdict exact / preuve |
|---|---|
| BLOCKER connus du périmètre revu |0ouvert ; aucune nouvelle fuite/crash/perte de données confirmée |
| MAJOR produit hors MFA connus |0ouvert ; montant vide et statut Contact corrigés localement ; preuves UI différées |
| MFA production readiness |1MAJOR ouvert : P6ONE_MFA_ACCOUNT_RECOVERY_V1, prochain lot obligatoire |
| CLOSURE_TARGETED_TESTS | PASS :47tests distincts du périmètre impacté, dont8nouveaux ; résultats39+2+5+1, zéro échec. Les297acquis restent la base antérieure, pas une prétendue nouvelle exécution globale305 |
| RELEVANT_LEGACY_TESTS | Acquis conservés pour le code non touché ; aucun contrat legacy obsolète restauré |
| SQL_TESTS pertinents | Acquis conservés, aucun delta SQL/RPC/RLS/base ni rejeu WBS/cross-tenant/numérotation |
| TYPECHECK_FULL | PASS : `npx tsc --noEmit --incremental false`, exit0, sortie24376/7976b0 ; contrôle TypeScript complet du dernier rebuild égalementPASS40s |
| LINT ciblé | PASS : montant puis Contact, zéro diagnostic nouveau sur les fichiers modifiés/ajoutés |
| LINT_NO_NEW_REGRESSION | PASS :770fichiers,364erreurs/60warnings ; comparaison exacte au rapport767fichiers précédent :0signature ajoutée,0retirée, y compris message/règle/sévérité/positions/type de nœud ; dernier delta HTML/test contrôlé par lint ciblé0diagnostic, pas de full lint répété |
| BUILD | PASS : dernier `P6ONE_FINAL_BUILD=1 npm run build`, `.next-business-final`, exit0 ; compilation18,7s, TypeScript40s,23pages statiques. Aucun service touché |
| GIT_DIFF_CHECK | PASS : exit0 après corrections ; nouveaux fichiers contrôlés aussi pour blancs finaux et marqueurs de conflit |

Une sous-suite de39tests couvre les consommateurs de command/P6BusinessWorkspace ;
elle contient des assertions statiques inchangées des mêmes fichiers de test.
Ce n'est pas une nouvelle recette UI/RACI/flèche ni un rejeu transactionnel.

## Manifeste et limites du gel

`qa-20261014/source-functional-candidate-20261021.sha256` dans le workspace :
840sources/tests/configurations couvertes. Par rapport aux837acquis :
4fichiers modifiés (P6BusinessWorkspace, ThirdPartiesWorkspace, command,
thirdPartyPresentation),3ajouts (parseur montant et2tests). Aucun autre delta
produit dans ce snapshot de reprise. Aucun commit/push/deploy ni nettoyage
des changements utilisateur, caches ou preuves.

| Artifact réel | SHA256 |
|---|---|
| source-functional-candidate-20261021.sha256 |4C4A03F24EB58D3B339A9811F3F76B45F22C328BF8B2DFA24542904E91A22106|
| lint-functional-candidate-20261021.json |B84B7721BE6F872EE875333309D312A71962C9345088033845F1F557972EF0C1|
| build-functional-candidate-20261021.log |F8B58F86052497F1D6ECDA9AB0076E2E99396C6BF1F563FDCE67F8045397C62A|
| build-functional-candidate-decimals-20261021.log — dernier code |FD5E5706E7766882F741D24C653B491E0666E432E39D5A0649A890C891799587|

Les captures acquises gardent leurs dimensions physiques réelles et le contexte
Chrome100% documenté, sans nouveau PASS responsive sur les deux deltas UI.
Ces deux contrôles sont explicitement PENDING_MFA. Aucun écran ni donnée créé
pour une fausse preuve. Ne pas confondre ce manifeste avec une livraison production.

## Ordre de suite obligatoire

FUNCTIONAL FREEZE CANDIDATE → **MFA ACCOUNT RECOVERY V1**
→ fermeture des seules preuves PENDING_MFA → TRUE E2E FREEZE
→ Ressources/RH → Finance → Documents → Pilotage → IA
→ Platform True E2E → Production readiness → Déploiement.

Le lot métier/UI courant s'arrête au candidat fonctionnel ; pas de polish
supplémentaire ni d'autres modules. Aucun développement MFA engagé dans cette
reprise. Le verdict TRUE E2E reste interdit tant que les preuves ci-dessus sont PM.

## Suite MFA — cadrage bootstrap du21/10, sans modification du candidat

Décision propriétaire : aucune autorité indépendante préexistante disponible
pour le Founder unique. Le bootstrap exceptionnel est soumis à revue avant
toute révocation. Voir `P6ONE_MFA_FOUNDER_BOOTSTRAP_REVIEW_20261021.md` et
`P6ONE_MFA_ACCOUNT_RECOVERY_V1.md`.

Ajouts isolés non branchés : modèle/checklist de revue et messages de progression
MFA,23tests unitaires PASS, lint et TypeScript ciblés PASS. Aucun fichier produit
du snapshot candidat n'a été édité par ce delta ; les nouveaux fichiers MFA
ne sont pas présentés comme couverts par son manifeste840. Aucun gate candidat
rejoué et aucun nouveau PASS interactif acquis. Les10verdicts PENDING_MFA restent
inchangés. Aucune opération Auth/DB/service/secret/rôle/grant/RLS/NOVA/production.

La suppression du dernier facteur sans quarantaine durable complète n'est pas
une solution acceptable. La racine de confiance du propriétaire plateforme,
la quarantaine des accès directs et l'audit intégré restent à démontrer avant
recette destructive. Le TRUE E2E et la production readiness ne sont pas acquis.

### Décision suivante : recette fixture QA autorisée

Implémentation MFA seule poursuivie : délai QA5min séparé de production24h,
challenge10min, orchestrateur fixture refusant toute cible Founder ;11nouveaux
tests de ports PASS, lint et TypeScript ciblés PASS. Aucun consommateur métier,
login, proxy ou snapshot candidat modifié. Pas de rejeu des23tests MFA précédents
ni des gates métier acquis.

La recette réelle est bloquée par le branchement du garde PostgREST : les ACL
constatées nécessitent un EXECUTE explicite sur le nouveau garde. L'interdiction
actuelle des modifications de grants est respectée ; aucun DDL/DML, changement
de grant/RLS/rôle/config/service ou facteur effectué. Inspection des seules
métadonnées QA en READ ONLY/ROLLBACK, sans secret, claims ni simulation. Le
branchement Auth admin QA reste à établir sans lecture de clé par l'agent.
Le candidat fonctionnel reste PASS ; les10preuves PENDING_MFA restent PM.

### Exception suivante exécutée : SQL du garde QA seulement

Le garde et son ledger privé Admin sont installés dans le clone QA autorisé,
après recette SQL ROLLBACK PASS et COMMIT contrôlé. Les seuls nouveaux GRANT
EXECUTE émis portent sur ce garde, anon/authenticated. Empreintes des droits,
objets existants et données métier/NOVA inchangées. Appel anonyme direct HTTP204
sans données ; ledger privé non exposé HTTP406. Aucun Auth/claim/token/facteur
ou compte modifié, aucun service redémarré ni port3000 touché.

Hook non activé : PostgREST14.12 ignore le SET database-only envisagé ; son
paramètre doit ici être attaché au rôle technique authenticator dans le seul
clone. ALTER ROLE non exécuté sous l'interdiction actuelle. Deuxième limite :
aucune capacité Auth admin QA déjà disponible dans le runtime contrôlé ; signup
désactivé, aucun secret recherché/extrait. Voir dossier MFA pour détails.
SQL installé n'est pas une preuve REST/RPC en quarantaine : verdicts runtime et
fixture E2E toujours non acquis, Founder toujours interdit. Les10PM restent PM.

### Exception suivante : activation effective du hook MFA QA

Autorisation explicite reçue pour le seul ALTER ROLE authenticator IN DATABASE
du clone QA, paramètre db_pre_request exact. Appliqué et rechargé via NOTIFY,
sans redémarrage/recréation. Setting effectif conforme ; une requête REST réelle
non-RPC incrémente de0à1 l'appel du garde sous anon. Autres attributs/memberships/
ACL/RLS/policies inchangés dans le contrôle transactionnel.

Ajout isolé d'une CLI serveur de vérification du credential admin QA, sans
mutation ni endpoint navigateur :8nouveaux tests PASS, lint ciblé PASS.
Injection manuelle dans `.env.qa.mfa.local`, jamais lu/créé par l'agent, aucun
secret recherché/affiché. Contrat et commande placeholder dans le dossier MFA.
Le hook est PASS ; les preuves authentifiées de quarantaine REST/RPC, ancienne
session et fixture E2E restent non acquises, en attente du credential opérateur.
Founder toujours interdit. Aucun fichier métier candidat modifié par cette
étape, aucun gate stable rejoué ; les10PENDING_MFA restent PENDING_MFA.

### Source Auth admin QA raccordée sans émission

Inspection technique étendue explicitement autorisée : le JWT service_role
existant est stocké dans les plugins request-transformer de
`supabase_kong_p6one-v18-lot0-restore:/home/kong/kong.yml`, pas dans ses env ni
ses consumers. Un seul token distinct sélectionné en mémoire, jamais affiché.
Binding du destinataire Auth confirmé vers le clone exact ; GET admin officiel
PASS avant raccord au seul fichier local `.env.qa.mfa.local` ignoré par Git.
Commande exacte `node --env-file=... scripts/mfa-qa-auth-admin.mjs --check` :
configured:true, adminAuthorized:true. Aucune action humaine requise.

Six nouveaux tests du connecteur PASS, lint ciblé PASS. Aucun JWT signé/dérivé,
aucun Auth/rôle/grant/RLS/facteur/Founder/NOVA/production modifié ; code candidat
inchangé. Fixture E2E non acquise par ce seul probe ; les10PM restent PM.
