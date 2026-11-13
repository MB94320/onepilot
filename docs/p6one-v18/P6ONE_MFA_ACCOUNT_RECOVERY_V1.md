# P6ONE_MFA_ACCOUNT_RECOVERY_V1

## Fermeture du lot QA — preuves réelles conservées

Recovery Founder et restauration des accès sont terminés. Les dix preuves
métier différées sont désormais fermées, y compris Save/reopen/F5 WBS/jalon sous
Inès normalement authentifiée. Le credential QA existant a été consommé sans
affichage ni nouvelle copie, aucun reset/Auth/RBAC/RLS modifié pour cette connexion.

MFA_RECOVERY_API / TRANSACTIONAL_STATE / CHALLENGE / SECURITY_DELAY / QUARANTINE /
REST_BLOCK / RPC_BLOCK / EXISTING_SESSION_BLOCK / OLD_FACTOR_REVOKED / NEW_FACTOR /
RECOVERY_CODES / SESSION_POLICY / AUDIT / IDEMPOTENCE / CONCURRENCY / CROSS_TENANT /
NO_PRIVILEGE_ESCALATION / NO_SECRET_EXPOSURE / FAILURE_PATHS / F5_RESUME = PASS
sur les preuves QA et tests déjà référencés, sans rejeu.

UI : entrée et résultat final « Accès rétabli », compte exact et F5 observés ;
nouvel enrôlement et saisie Authenticator effectués par le propriétaire, vérifiés
par les événements provider/serveur et la session normale. Cette preuve humaine
complète la réserve UI explicitement acceptée ; elle n'est pas présentée comme
une capture QR/TOTP ni une seconde exécution Chrome de la fixture serveur.

Gates du code courant :6contrats affectésPASS, typecheck completPASS, lint
sans nouvelle signaturePASS, build indépendantPASS et diff-checkPASS. Aucun
nouveau delta des mécanismes MFA depuis les44tests ciblés acquis et le dernier
contrôle10tests de présentation. Empreintes et rapports : checkpoint candidat.

**P6ONE_HOME_ADMIN_COMMERCE_PROJECT_QUALITY_TRUE_E2E_FREEZE_PASS** pour ce périmètre
QA. **MFA production readiness reste NON VÉRIFIÉE** : politique24h et configuration
environnement cible, transport notifications, autorité indépendante désignée,
runbook et exercice de déploiement seront traités sans réarchitecture du flux.
La livraison effective des12événements outbox Founder n'est pas revendiquée.
Les sections suivantes sont chronologiques ; les anciens arrêts/incomplétudes
ne sont pas le statut courant du lot QA fermé.

## Consolidation après retour du propriétaire — 21/10/2026

La demande `bc9091da-397b-400c-86c9-4dd8f24a9f29` est **COMPLETED**,
quarantaine **MFA_RECOVERY_COMPLETED**. Nouvel enrôlement enregistré à
17:12:06Z, vérification à17:16:05Z, completion à17:16:05Z. Relecture privée :
un nouveau facteur vérifié, zéro ancien facteur, zéro ancienne session,
snapshot canonique des habilitations identique. Douze événements audit et
douze événements outbox ; aucune livraison email prétendue.

Retour utilisateur : session Founder/Super Administrateur ouverte normalement.
Chrome montre « Accès rétabli », compte attendu et habilitations inchangées ;
le même résultat revient après F5. Capture sans secret :
`founder-recovery-completed-20261021.png` dans le dossier de preuves visuelles.
Le QR et le TOTP humains ne sont ni capturés, ni relus, ni archivés par l'agent.
Le succès serveur du nouvel enrôlement est démontré ; aucune nouvelle recette
des mécanismes MFA serveur déjà PASS n'est exécutée.

FOUNDER_NORMAL_LOGIN / NEW_TOTP_ACCEPTED / ROLE_UNCHANGED /
PERMISSIONS_UNCHANGED / SESSION_SECURITY / RECOVERY_AUDIT = PASS.
L'ancien facteur est absent : rejet par impossibilité de l'utiliser, sans
inventer ni soumettre un ancien code secret. Le résultat UI final et F5 sont
PASS ; l'inspection visuelle indépendante du QR pendant l'intervention humaine
n'a pas été réalisée et n'est pas rétroactivement présentée comme une capture.
Les paragraphes suivants sont l'historique, pas le point de reprise actuel.

Statut historique avant le retour de connexion du propriétaire : **FOUNDER_QA_EXPLICITLY_AUTHORIZED — RECOVERY_IN_PROGRESS — UI_RESERVATION_ACCEPTED_BY_OWNER**.
Les sections antérieures conservent l'historique. L'implémentation n'est PAS certifiée E2E ni production-ready.

### Point de reprise exact : réauthentification normale avant nouveau QR

Demande `bc9091da-397b-400c-86c9-4dd8f24a9f29` : après les cinq minutes réelles,
challenge émis depuis Chrome puis consommé par la confirmation autorisée.
Le serveur a révoqué officiellement **ONEPILOT Authenticator**, vérifié son
absence et exécuté/vérifié le sign-out global. Lecture privée :
`REENROLLMENT_REQUIRED`, quarantaine `MFA_REENROLLMENT_REQUIRED`, ancien facteur0,
anciennes sessions0, snapshot des permissions identique.

Chrome QA : `/login`, identifiant habituel déjà renseigné, champ mot de passe
vide. Aucun autoremplissage obtenu, aucune lecture de mot de passe/gestionnaire,
aucune fabrication de session. Le sign-out global exige une connexion normale
avant l'enrôlement ; le propriétaire doit la compléter directement dans la page.
Cette dépendance humaine intervient avant le QR, contrairement à l'objectif
d'intervention Authenticator seule ; ne pas contourner pour satisfaire cet objectif.

Après confirmation de connexion : reprendre le même onglet, laisser le garde
rediriger vers Recovery, cliquer uniquement « Associer ma nouvelle application »,
ne capturer ni transmettre le QR/seed, puis laisser le propriétaire scanner et
soumettre le nouveau TOTP. Ne pas rejouer start/challenge/révocation et ne pas
révoquer un autre facteur. Pas de nouveau facteur créé à ce point d'arrêt.

FOUNDER_OLD_FACTOR_REVOKED = PASS ; FOUNDER_PRIOR_SESSIONS_REVOKED = PASS ;
FOUNDER_ROLE_AND_PERMISSIONS_UNCHANGED = PASS (snapshot canonique) ;
FOUNDER_RECOVERY_QUARANTINE = PASS ; FOUNDER_NEW_TOTP_ACCEPTED / NORMAL_LOGIN /
RECOVERY_UI_COMPLETE = PENDING_HUMAN_REAUTH_AND_ENROLLMENT.
L'ancien TOTP n'a pas été inventé/testé comme valeur connue : l'absence officielle
de son facteur est prouvée. Les preuves métier et le TRUE E2E restent différés.

## Recovery Founder QA — autorisation finale et exécution en cours

Le propriétaire a explicitement autorisé la récupération du seul Founder QA
existant, en acceptant la réserve Chrome QR/TOTP. Cela n'autorise aucune
modification de rôle/membership/grant/RLS/tenant, production/port3000/NOVA ou
autre compte. Le statut « Founder intact » des sections suivantes est historique.

Demande liée au compte vérifié dans la session normale :
`bc9091da-397b-400c-86c9-4dd8f24a9f29`.
Approbation opérateur exceptionnelle enregistrée à17:02:47Z, expiration18:02:47Z,
référence `USER-EXPLICIT-FOUNDER-QA-RECOVERY-20261021-UI-RESERVATION-ACCEPTED`.
Audit/outbox enregistrés, aucune autorité indépendante inventée.

Start effectué depuis Chrome sur le compte affiché, autorité FOUNDER_BOOTSTRAP.
Demande créée17:02:51Z ; délai canonique QA jusqu'à17:07:51Z (19:07:51 locale).
Lecture privée après start : MFA_RECOVERY_QUARANTINE effective, snapshot des
permissions strictement inchangé, ancien facteur toujours présent. F5 reprend
la lecture de l'état serveur ; navigation vers l'Accueil renvoyée vers Recovery
pendant la quarantaine. Aucun PASS de fin de récupération attribué à ce stade.

Arrêt humain prévu uniquement devant le nouveau QR : aucun QR/seed/TOTP/token
dans le chat, la documentation ou les captures. Le propriétaire scanne et saisit
son code directement dans l'application. Après validation, refermer les seules
preuves métier PENDING_MFA puis les gates nécessaires ; aucun freeze anticipé.

## Dernière preuve — Auth TOTP activé et recette réelle exécutée

L'exception utilisateur sur les deux flags a été appliquée au seul conteneur Auth
QA. Image/ports/clés/volumes/réseaux/autres paramètres effectifs comparés et
conservés. Ancien conteneur arrêté pour rollback :
`p6one_business_qa_auth_20261012_rollback_totp_1792599103744`.
Santé Auth200, ENROLL=true et VERIFY=true. Aucun REST/gateway/port3000/production
modifié. Docker matérialise le défaut `OomKillDisable:null` en `false` lors de
la création : comportement identique (OOM killer reste activé), différence
de représentation explicitement conservée dans la preuve, pas masquée.
Deux premiers remplacements ont échoué sur cette comparaison et ont restauré
l'original ; leurs conteneurs candidats restent arrêtés, aucun n'est utilisé.

### Exécutions fixture, sans Founder

| Preuve | Fixture / demande | Résultat |
|---|---|---|
| Premier parcours réel, délai300s | 430710d5-dccb-4846-8c54-6606b1a6bb76 / 2d346bfc-2840-4a6f-8da7-64440d0d2513 | Recovery COMPLETED ; contrôle final REST du harnais FAIL car session AAL1 en cache |
| Cas d'échec / concurrence | f62c8e37-17f5-4fca-9de2-567db8b2d186 / ac6c9c21-526e-4abe-90aa-ea7e7f3d33ed | 28 assertions runtime PASS, recovery COMPLETED |
| Scénario affecté après correction du lecteur SSR | beef6ecd-255b-4c8b-9ce4-38661257db50 / 6f0c8903-2cc4-491c-a652-fae4333cf97b | Délai réel300s, parcours API complet et restauration REST/RPC PASS |

Le deuxième scénario utilise une **injection de défaut QA documentée** :
horodatages de challenge volontairement expirés puis état prêt pour exercer
la concurrence sans nouvelle attente. Sa valeur de délai dans la fixture vaut
-1 seconde et n'est PAS présentée comme preuve du délai canonique. Les deux
parcours ordinaires démontrent le délai300s réel ; politique produit inchangée.

Contrôles réellement acquis : MFA actif et session normale, start, code préémis,
quarantaine, REST/RPC/API métier403 avec ancien token, mauvais compte/contexte
tenant/recovery ID/autorité refusés, délai réel, challenge unique, révocation
officielle, ancien TOTP refusé, réauthentification mot de passe, vrai QR API
décodé uniquement en mémoire, mauvais nouveau TOTP refusé, nouveau TOTP accepté,
finalisation serveur, nouvelle session AAL2 relue depuis les cookies SSR,
REST200/RPC204 rétablis, ancien token toujours403, état COMPLETED relu.
Le snapshot canonique des permissions/memberships/tenant/rôles/grants doit être
strictement identique pour que `complete` réussisse ; cette vérification a passé.
Fixtures Auth-only sans membership ni grant métier : aucun accès métier n'a été
créé pour faciliter les tests. Le test cross-tenant prouve le refus du contexte
tenant incorrect et d'un autre compte, pas une nouvelle campagne RLS métier.

Cas négatifs réels : code invalide/consommé, annulation idempotente sans sortie de
quarantaine, reprise exigeant nouvelle approbation, expiration challenge sans
révocation, double start → même demande, double consume → un seul gagnant,
double enroll → un seul gagnant, QR perdu → retrait officiel du seul facteur
non vérifié, finalisation prématurée refusée, double complete idempotent.
Audit : une seule révocation confirmée et une seule completion pour le scénario
concurrent ; tous les événements de cette demande ont leur outbox PENDING.
Aucun e-mail délivré n'est prétendu ; aucun ancien refresh token testé directement,
mais suppression réelle des anciennes sessions vérifiée en SQL et ancien access
token bloqué par le garde avant ET après completion.

### UI et limite de preuve à ne pas transformer en vert

Chrome QA réel : lien « Je n'ai plus accès à mon application » ouvre
`/auth/recovery`, shell normal, libellés français, compte concerné affiché,
rechargement F5 et lecture serveur. État initial maintenant LOADING jusqu'à la
réponse, UNAVAILABLE neutre en cas d'erreur, pas de faux état NONE autorisé.
La session existante affichée est le compte Founder ; seules ces lectures et
navigations ont été effectuées. Aucune demande/start/code/revocation Founder.

Le parcours Chrome intégral avec saisie du QR/nouveau TOTP de la fixture n'est
**PAS ACQUIS**. Le runtime d'automatisation ne peut pas joindre les services QA
depuis son helper (503), contrairement au harnais serveur autorisé. Les propositions
de transfert par fichier puis pipe autonome ont été refusées par auto-review
(persistance de credentials / surface locale non authentifiée). Aucune n'a été
exécutée, aucun fichier de credentials ni pipe créé. Pas de contournement.
Les deux helpers temporaires de navigateur ont été supprimés par patch ; seuls
les scripts de preuve exécutés sont conservés. Une préparation serveur de
d79bd6ad-e78c-4d26-ac60-3f21a2127861 a ajouté un facteur de fixture hors recovery ;
elle n'est pas comptée comme recette. Aucun seed/codesecret n'a été persisté.

Capture sans QR/code dans le dossier de preuves local :
`mfa-recovery-entry-20261021.png` (viewport réel, pas une preuve responsive exhaustive).

Validation locale : 44 tests ciblés MFA PASS ; après dernier delta de présentation
compte/chargement, 10 tests directement impactés PASS, typecheck MFA PASS, lint
ciblé sans erreur/warning. Aucun build/global gate acquis précédemment n'est
prétendu couvrir le nouveau delta ; gates finaux après fermeture des preuves.

### Verdict conservateur courant

- MFA_FIXTURE_API_SECURITY_E2E = PASS.
- MFA_RECOVERY_API / TRANSACTIONAL_STATE / CHALLENGE / QUARANTINE / REST_BLOCK /
  RPC_BLOCK / EXISTING_SESSION_BLOCK / OLD_FACTOR_REVOKED / NEW_FACTOR /
  RECOVERY_CODES / SESSION_POLICY / AUDIT / F5_SERVER_RESUME / IDEMPOTENCE /
  CONCURRENCY / CROSS_TENANT_CONTEXT_BINDING / NO_PRIVILEGE_ESCALATION = PASS
  dans le périmètre décrit, sans extension de preuve.
- MFA_RECOVERY_NO_SECRET_EXPOSURE = PASS pour les exécutions réalisées : aucun
  secret dans stdout, captures, audit, outbox ou documentation. Le QR est une
  réponse image transitoire d'enrôlement, uniquement traité en mémoire.
- MFA_RECOVERY_UI_ENTRY_SMOKE = PASS ; MFA_RECOVERY_UI_FULL = NOT_VERIFIED.
- MFA_FIXTURE_RECOVERY_E2E, au sens Chrome+API intégral demandé = PARTIAL,
  pas un PASS sans réserve malgré le PASS du harnais API.
- FOUNDER_RECOVERY_READY = NO sans acceptation explicite de cette réserve UI.
  Table d'approbation bootstrap toujours vide ; aucun facteur Founder touché.
- TRUE E2E FREEZE / PRODUCTION READY = NON ATTRIBUÉS.

## Reprise courante — implémentation et BLOCKER fournisseur démontré

Le delta MFA comprend maintenant :

- UI de récupération liée au lien Login ; états persistants, reprise F5,
  codes de secours affichés une fois, revue indépendante et réauthentification TOTP.
- Handlers serveur authentifiés, contrôle Origin, limite de corps 4096 octets,
  erreurs métier sans stack/secret, absence de secret admin dans les surfaces client.
- Moteur SQL transactionnel privé : une demande active par compte, contrôle
  acteur/session, preuve indépendante ou code préexistant, challenge SHA-256
  lié à la demande et usage unique, délai QA 5 minutes / cible production 24 heures.
- Quarantaine commune Next/PostgREST, verrou partagé des accès métier et exclusif
  de l'entrée en recovery. Le garde existant est réutilisé, pas de second garde.
- Révocation/listage officiels Auth admin, sign-out global, vérification serveur
  de la disparition des anciens facteurs/sessions, réenrôlement et validation
  réelle attendue avant toute sortie de quarantaine.
- Audit append-only existant étendu, outbox privée ; notification créée sans
  prétendre qu'un e-mail a été délivré. Reprise d'enrôlement incomplet, annulation
  sans déprotection, réconciliation conservatrice des résultats incertains.
- Bootstrap Founder distinct : table privée d'approbation **vide**, aucune API
  d'auto-approbation, aucune seconde autorité créée ou droit métier modifié.

Migration locale `20261021140738_p6one_mfa_recovery_workflow_v1_qa.sql` : répétition
ROLLBACK puis application COMMIT dans le clone exact, sans migration distante.
Comparaison automatique : 1485 relations et 3664 fonctions préexistantes,
ACL/owners/SECURITY DEFINER, rôles, memberships, policies et defaults inchangés.
Aucun GRANT/ALTER ROLE/RLS/policy supplémentaire. Le hook acquis n'est pas reconfiguré.

### Preuves exécutées dans cette reprise

- 10 nouveaux tests ciblés de contrat/sécurité : PASS. Ce sont des contrôles
  unitaires/statiques, pas une preuve UI/Auth E2E.
- Typecheck du périmètre MFA : PASS ; lint du nouveau périmètre : PASS.
- Credential/raccord/check admin acquis conservés, non rejoués.
- Appel runtime serveur `deployment` : base exacte QA et délai 300 secondes PASS.
- Recette réelle via Auth officiel : création de quatre comptes dédiés QA,
  connexion normale mot de passe, puis refus d'enrôlement **HTTP 422**,
  code fournisseur **mfa_totp_enroll_not_enabled**. Aucun appel de révocation.
- Inspection limitée aux paramètres MFA non sensibles du conteneur QA :
  `GOTRUE_MFA_TOTP_ENROLL_ENABLED=false`,
  `GOTRUE_MFA_TOTP_VERIFY_ENABLED=false`, maximum facteurs 10.
  Image existante `public.ecr.aws/supabase/gotrue:v2.192.0` inchangée.

### Effets exacts et point d'arrêt

Fixtures créées par les deux tentatives, sans grant/membership métier :

| Usage | Identifiant QA |
|---|---|
| Première fixture | d79bd6ad-e78c-4d26-ac60-3f21a2127861 |
| Première isolation | eb2fc983-2de6-4e06-bd8b-42505c2e8f87 |
| Seconde fixture | f62c8e37-17f5-4fca-9de2-567db8b2d186 |
| Seconde isolation | 6be5c170-556f-47af-9fbd-0141979fe285 |

Contrôle READ ONLY après arrêt : zéro facteur pour ces fixtures, zéro demande
recovery, zéro autorisation bootstrap Founder. Ne pas prétendre qu'Auth ou la
base sont totalement inchangés : comptes QA et modèle Recovery ont été créés.
Founder, NOVA, production, port3000 et droits métier non modifiés.

Outil de scan QR jsQR installé uniquement dans `.env.qa.mfa.tools` ignoré,
pas de dépendance produit ajoutée. QR/seed/password de fixture uniquement en
mémoire du processus ; aucune capture/valeur sensible dans les preuves.

**ROOT CAUSE :** les deux capacités TOTP du fournisseur QA sont désactivées.
**IMPACT :** impossible de démarrer la fixture avec MFA actif, puis de vérifier
un nouveau facteur ; aucun PASS E2E/REST-quarantaine/révocation n'est attribué.
**FIX :** activer uniquement ces deux booléens dans le seul Auth QA, même image,
ports, cibles et autres paramètres. Docker ne modifie pas les variables d'un
conteneur existant : remplacement équivalent nécessaire, ancien conteneur à
conserver arrêté pour rollback. Ce changement Auth global/recréation n'est pas
couvert par les exceptions précédentes limitées au garde/REST.
**RISQUE :** courte indisponibilité Auth QA ; activation TOTP QA globale,
configuration réversible avant toute révocation. Aucun retrait de facteur automatique.
**AUTORISATION REQUISE :** exception précise sur ces deux booléens et remplacement
du seul conteneur Auth QA. En attente ; aucune modification effectuée.

MFA_FIXTURE_RECOVERY_E2E = BLOCKED_QA_TOTP_DISABLED / NOT_PASSED.
MFA_RECOVERY_PRODUCTION_ARCHITECTURE_READY = NOT_VERIFIED.
FOUNDER_RECOVERY_READY = NO. TRUE E2E non attribué. Pas de build global rejoué
alors que le delta MFA n'est pas stabilisé ni recetté.
Décision utilisateur du 21/10/2026. Classification :
**MAJOR PRODUCTION READINESS ITEM / PRODUCTION_READINESS_SECURITY_UX**.

## Ordre impératif de livraison

FUNCTIONAL FREEZE CANDIDATE HOME / ADMIN / COMMERCE / PROJECT / QUALITY
→ **MFA ACCOUNT RECOVERY V1**
→ fermeture des preuves PENDING_MFA → TRUE E2E FREEZE
→ Ressources / RH → Finance → Documents → Pilotage → IA
→ Platform True E2E → Production readiness → Déploiement.

Ce chantier est le prochain lot obligatoire, pas une simple amélioration
facultative. Aucun module restant ni déploiement public ne doit passer devant.
Le candidat métier reste figé ; le chantier séparé MFA est maintenant engagé
uniquement sur ses fondations non exécutantes. Le freeze local métier ne
constitue pas une autorisation de mise en production.

La décision de fermeture du21/10 impose de ne plus chercher de session Founder,
redemander des connexions ou diagnostiquer l'infrastructure dans le lot courant.
Le registre borné des preuves différées est
`P6ONE_FUNCTIONAL_FREEZE_CANDIDATE_20261021.md`. Une preuve PENDING_MFA n'est ni
PASS ni FAIL produit ; seul son exercice réel pourra fermer le TRUE E2E.

## Constat et séparation des sujets

`P6ONE_MFA_RECOVERY_FLOW = NOT_IMPLEMENTED`.
Dans `src/app/login/page.tsx`, le bouton « Je n’ai plus accès à mon application »
affiche une consigne de vérification d'identité ; il n'ouvre pas un parcours
fonctionnel de récupération MFA. `/forgot-password` et `/reset-password` ne
constituent pas une preuve de récupération d'un facteur TOTP perdu.

La récupération ponctuelle éventuelle du compte QA Founder existant reste
soumise à une autorisation séparée. Elle ne doit pas être confondue avec
l'implémentation et la validation du produit V1.

## Périmètre minimum à implémenter

- Application Authenticator perdue, changement de téléphone, TOTP inaccessible,
  compte bloqué par MFA.
- Vrai parcours depuis le bouton existant : demande, suivi, décision et résultat
  compréhensibles ; erreurs et refus explicites, reprise F5/session.
- Vérification d'identité obligatoire avant récupération ; méthode à définir et
  valider dans ce lot, aucune preuve d'identité fictive ou présumée.
- Réenrôlement sécurisé et révocation de l'ancien facteur, selon les capacités
  officielles du fournisseur Auth et un ordre d'opérations validé en recette.

## Autorités à définir explicitement avant implémentation

Établir la matrice USER SELF-SERVICE / FOUNDER / PLATFORM AUTHORITY : qui demande,
qui vérifie, qui approuve, pour quel type de compte et quel périmètre tenant.
Ne pas inférer un droit de récupération du simple rôle Admin organisationnel.
En particulier, un Admin organisationnel ne peut pas supprimer arbitrairement
un facteur d'un compte Founder plateforme. Pas d'auto-approbation privilégiée
présumée ni de contournement des contrôles existants.

Interdits : désactivation MFA silencieuse, bypass MFA, récupération sans
vérification d'identité, exposition de secret MFA, JWT fabriqué, service_role
côté client, élévation implicite de privilège.

## Audit obligatoire

Tracer compte concerné, demande, initiateur, vérification, approbateur, ancien
facteur révoqué, nouveau facteur enrôlé, dates, résultat et raison. Référencer
les facteurs sans journaliser de secret TOTP, QR secret, code OTP ou jeton.

## Plan d'exécution et gates de sortie

1. Inventorier les primitives Auth existantes et les capacités officielles du
   fournisseur ; définir la politique d'identité et la matrice d'autorité.
2. Concevoir puis implémenter le parcours UI/API serveur et l'audit ; aucune
   architecture de récupération parallèle inventée dans le lot précédent.
3. Recette QA dédiée : TOTP valide/invalide, perte de facteur, récupération
   autorisée/refusée, réenrôlement, ancien facteur inutilisable après révocation,
   nouveau facteur fonctionnel, audit, F5, session, cross-tenant, rôles et absence
   d'élévation de privilège. Ne pas réutiliser NOVA comme fixture de mutation.
4. Revue sécurité et preuve E2E avant passage aux modules restants ; aucune
   production readiness déduite d'une simple présence d'écran.

| Verdict de sortie | État actuel |
|---|---|
| P6ONE_MFA_RECOVERY_E2E | NOT_VERIFIED — non implémenté |
| P6ONE_MFA_REENROLLMENT | NOT_VERIFIED |
| P6ONE_MFA_OLD_FACTOR_REVOKED | NOT_VERIFIED |
| P6ONE_MFA_AUDIT | NOT_VERIFIED |
| P6ONE_MFA_NO_PRIVILEGE_ESCALATION | NOT_VERIFIED |
| P6ONE_MFA_PRODUCTION_READY | NOT_VERIFIED — production bloquée sur ce gate |

À la sortie du chantier, ces verdicts doivent être renseignés PASS/FAIL avec
leurs preuves. Aucun PASS n'est acquis par cette seule spécification.

## Décision : Founder unique, aucun vérificateur indépendant préexistant

Le propriétaire confirme l'absence d'une seconde autorité plateforme ou d'un
opérateur indépendant préalablement habilité. Le recovery assisted normal ne
peut donc pas être appliqué à cet incident. Aucun rôle ni code de secours créé
maintenant ne constituera une preuve rétroactive.

Proposition détaillée soumise à revue :
**[P6ONE_MFA_FOUNDER_BOOTSTRAP_REVIEW_20261021.md](P6ONE_MFA_FOUNDER_BOOTSTRAP_REVIEW_20261021.md)**.
La suppression du facteur Founder reste interdite jusqu'à une nouvelle
autorisation explicite, après revue et recette QA du mécanisme complet.

## Fondations locales livrées, sans branchement Auth

- `src/lib/auth/mfaRecoveryReview.ts` : checklist de revue liée à une demande,
  un compte, un projet Auth, un environnement et un tenant ; vérification de
  présence, refus, dates et ambiguïté des références de preuve.
- Même module : éligibilité à la revue indépendante, jamais une permission de
  révocation ; exige une autorité plateforme issue du serveur, AAL2 récent,
  compte distinct et même projet Auth. Le rôle Admin tenant ne suffit pas.
- Messages français de progression et repli neutre pour états inconnus ou
  propriétés héritées. Aucun identifiant de facteur, secret ou erreur technique
  arbitraire n'est projeté par ces messages.
- `tests/v17-founder-mfa/recovery-review.test.ts` : **23 tests unitaires PASS**.
  Lint ciblé **PASS**, TypeScript strict ciblé **PASS**. Pas de suite globale rejouée.

**Limite essentielle :** les preuves de test sont synthétiques. La checklist ne
vérifie pas un justificatif réel, n'est pas une API d'autorisation et retourne
toujours `executionAuthorized: false`, même lorsque tous ses items sont verts.
Un futur adaptateur serveur devra établir la provenance et la validité des
preuves ; il ne devra jamais accepter ces valeurs d'un payload navigateur.
Ni endpoint, ni commande Auth, ni stockage en mémoire présenté comme durable,
ni migration, ni nouveau secret, ni nouvelle session n'ont été ajoutés.

Les tests expiration/tenant/autorité portent sur ce modèle de revue uniquement.
Ils ne prouvent ni l'usage unique concurrent en DB, ni le rejet effectif d'un
ancien TOTP, ni le nouvel enrôlement, ni la session/F5, ni l'audit immuable réel.
Ces preuves restent NOT_VERIFIED jusqu'à recette du flux intégré.

Recette locale du21/10 (exit0 pour chaque commande) :

```text
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-strip-types --test tests/v17-founder-mfa/recovery-review.test.ts
eslint src/lib/auth/mfaRecoveryReview.ts tests/v17-founder-mfa/recovery-review.test.ts
tsc --noEmit --strict --target es2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions --skipLibCheck src/lib/auth/mfaRecoveryReview.ts tests/v17-founder-mfa/recovery-review.test.ts
```

ESLint/TypeScript proviennent des binaires déjà installés dans `node_modules` ;
aucune installation ni changement de dépendance. Git diff-check ciblé exit0 ;
les5fichiers non suivis concernés ont aussi été contrôlés explicitement pour
blancs finaux et marqueurs de conflit : PASS. Recherche des consommateurs : seul
le nouveau test importe le module, aucune route/UI métier n'est branchée.

Empreintes SHA256 des ajouts exécutables :

| Fichier | SHA256 |
|---|---|
| src/lib/auth/mfaRecoveryReview.ts | E57D03405C648A6A737ADD8AC23ABCB8070E773178630DF0E981F14D0717CDC4 |
| tests/v17-founder-mfa/recovery-review.test.ts | E38850583D53AC3F090B012BC5660237BF70344B68FE3B2F38BBB73A5AB89841 |

## Checklist canonique des workflows critiques

Les lots suivants devront couvrir explicitement : HAPPY PATH, FAILURE PATH,
RECOVERY PATH, PERMISSION PATH, EMPTY DATA PATH et F5 / SESSION PATH.
La présence du happy path ne suffit plus à certifier un workflow critique.

## Suite : implémentation de l'exécution fixture et séparation des délais

La conception de principe et la recette destructive fixture QA ont été
autorisées par le propriétaire. La révocation Founder ne l'est toujours pas.
Production :24h cible ; QA :5min ; challenge :10min maximum.

`src/lib/auth/mfaRecoveryExecution.ts` ajoute les délais séparés et un
orchestrateur fixture QA : approbation serveur obligatoire, challenge aléatoire
256bits/empreinte seule, consommation atomique déléguée au stockage, quarantaine
et refus de toutes voies métier requis avant effet Auth, audit d'intention avant
révocation, relecture du facteur et refus des anciennes sessions après effet.
Un replay est refusé avant de réactiver une quarantaine. Timeout ou résultat
incertain : pas de retry de suppression ni de déverrouillage automatique.

L'exécuteur refuse systématiquement Founder et production, même avec des ports
valides. Il retourne seulement REENROLLMENT_REQUIRED ; aucun succès métier ni
libération d'accès n'est déduit de la seule révocation.

`tests/v17-founder-mfa/recovery-execution.test.ts` : **11 nouveaux tests PASS**,
lint ciblé PASS et TypeScript strict ciblé PASS. Ce sont des tests d'orchestration
sur ports substitués, **pas** une recette Auth/DB/REST réelle. L'atomicité du port
de challenge en test n'est pas une preuve de concurrence en base. Les23tests de
revue antérieurs sont conservés sans rejeu. Aucun gate métier840fichiers rejoué.

Commandes exécutées (exit0 après correction de la syntaxe de classe pour le
mode strip-types du Node installé) :

```text
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-strip-types --test tests/v17-founder-mfa/recovery-execution.test.ts
eslint src/lib/auth/mfaRecoveryExecution.ts tests/v17-founder-mfa/recovery-execution.test.ts
tsc --noEmit --strict --target es2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions --skipLibCheck src/lib/auth/mfaRecoveryExecution.ts tests/v17-founder-mfa/recovery-execution.test.ts
```

**Blocage réel :** aucun garde DB de récupération n'est installé ; les ACL
existantes n'accordent pas EXECUTE sur une nouvelle fonction à authenticated.
Le garde pré-requête nécessaire requiert donc une exception explicite limitée
aux deux droits d'appel du nouveau garde (anon/authenticated), sans aucun
changement des droits métier, des rôles ou des RLS. Voir9bis de la revue.
Le port Auth admin QA n'est pas branché ; aucune clé n'a été lue/recherchée.
Les ports durables, le branchement API et le nouvel enrôlement ne sont pas encore
intégrés. Aucune suppression de facteur ni création de compte fixture n'a eu lieu.

MFA_QA_FIXTURE_E2E = BLOCKED — garde/stockage/ports réels non branchés.
FOUNDER_REVOCATION = NOT_AUTHORIZED.
Toutes les preuves métier PENDING_MFA restent inchangées. Aucun TRUE E2E annoncé.

## Autorisation suivante : garde QA et GRANT ciblé appliqués

Le propriétaire a explicitement autorisé le garde, les deux droits EXECUTE
anon/authenticated, son hook QA et la recette fixture non Founder. Cette décision
ne lève pas l'interdiction de modifier les rôles existants ou d'extraire un secret.

Livraison locale :

- Migration créée par la CLI installée :
  `supabase/migrations/20261021092030_p6one_mfa_recovery_guard_qa.sql`.
  **QA ONLY : ne pas promouvoir dans une chaîne de migrations production.**
- `scripts/verify-mfa-recovery-guard-qa.ps1` : Rehearse / Apply / Verify,
  transaction bornée au clone exact PG17.6, empreinte des objets existants et
  rollback systématique des inserts de test.
- `tests/v17-founder-mfa/recovery-guard.sql` : owner/search_path, absence PUBLIC
  EXECUTE, privilèges du ledger, branche sans contexte Auth, absence de DML du
  garde et refus UPDATE/DELETE/TRUNCATE de l'audit.

Le premier essai de création d'un nouveau schéma a été intégralement rollbacké :
postgres ne dispose pas de CREATE sur cette base. Aucun droit supplémentaire
n'a été demandé/accordé : le ledger utilise le schéma privé Admin existant,
déjà possédé par postgres. Corrections du harnais SQL (alias local et exclusion
des deux nouvelles tables du seul fingerprint des objets préexistants) effectuées
avant application ; aucun échec n'a été reclassé PASS sans retest.

Recette SQL structurelle **ROLLBACK PASS**, puis application **COMMIT PASS**.
Les snapshots comparent les1475relations,237fonctions applicatives/Auth,
38schémas et1964triggers déjà présents ainsi que rôles/memberships/ACL par défaut,
policies et contenu métier des schémas couverts. Aucune modification constatée
sur ces objets préexistants, données métier/NOVA comprises. Seuls nouveaux
objets garde/ledger et leur ACL autorisée ajoutés ; aucun SET ROLE/claim/JWT,
aucune écriture dans Auth, aucune migration historique rejouée.

Le garde public est SECURITY DEFINER pour la seule lecture de l'état privé et
des métadonnées de session/facteur du sujet courant. Owner postgres, search_path
pg_catalog, identifiants qualifiés, zéro argument, zéro SQL dynamique, zéro DML.
Les états non terminés/annulés/expirés/ambigus restent refusés. Même une complétion
déclarée ne suffit pas : nouveau facteur réellement verified, ancien absent,
session AAL2 récente liée au remplacement et preuve de permissions obligatoires.
L'entrée en quarantaine d'une autorité plateforme est refusée par trigger privé.

Le contrôle des fonctions nouvelles a conservé les ACL par défaut existantes :
owner postgres et service_role canonique préexistant ; seuls les deux GRANT
EXECUTE supplémentaires autorisés ont été émis. Aucun GRANT service_role, aucun
GRANT de schéma/table, aucun défaut de privilège ni grant existant modifié.
Les deux nouvelles tables privées ont RLS activé sans policy client ; aucune
RLS métier existante n'a changé. L'audit append-only reste modifiable par un DBA
capable de supprimer les triggers : aucune inviolabilité contre l'hôte présumée.

Vérifications HTTP réelles après installation :

| Contrôle | Résultat |
|---|---|
| POST anonyme direct /rpc/p6one_mfa_recovery_guard sur REST QA56432 | HTTP204,0octet |
| GET ledger avec Accept-Profile p6one_admin | HTTP406,PGRST106, aucune donnée : schéma non exposé |
| Ledger quarantaine après appels/tests rollbackés |0ligne |
| Audit après appels/tests rollbackés |0ligne |

**Ne pas confondre ces contrôles avec une preuve du hook actif.**

### BLOCKER1 — activation PostgREST14.12 / interdiction ALTER ROLE

Le binaire QA est PostgREST14.12 ; le conteneur existant utilise `/bin/postgrest`
sans argument et sans montage de config. Le rôle de connexion constaté est
authenticator, sur le clone exact. Le source officiel14.12 précise explicitement
que `ALTER DATABASE ... SET pgrst.*` n'a aucun effet sur sa configuration.
Cette activation supposée a été retirée du fichier **avant COMMIT**.

La voie DB disponible serait exclusivement :

```sql
ALTER ROLE authenticator IN DATABASE p6one_business_completion_20261012a
  SET pgrst.db_pre_request = 'public.p6one_mfa_recovery_guard';
NOTIFY pgrst, 'reload config';
```

Cela ne change ni attribut de rôle, ni membership, ni grant/RBAC, mais c'est
une configuration attachée au rôle technique. **Non exécuté**, car la permission
actuelle interdit de modifier un rôle existant. Demander l'exception précise,
pas une nouvelle autorisation générale MFA. Aucun conteneur recréé/redémarré.
Un éventuel RESET de ce seul paramètre ne serait autorisé qu'avant effet Auth
et sans quarantaine active ; jamais comme repli automatique après révocation.

Source primaire : [PostgREST14.12 queryDbSettings](https://raw.githubusercontent.com/PostgREST/postgrest/v14.12/src/PostgREST/Config/Database.hs),
en particulier le commentaire et le filtre sur le rôle de connexion ;
[configuration14](https://docs.postgrest.org/en/v14/references/configuration.html).

### BLOCKER2 — capacité Auth admin QA non disponible au runtime contrôlé

GET public Auth/settings : disable_signup=true, mailer_autoconfirm=true.
L'inscription standard ne peut donc pas créer la fixture. Aucun runtime Edge
local n'est présent dans l'inventaire des conteneurs en exécution. Le contrôle
de présence des trois variables serveur standard, dans Kong local existant,
ne trouve pas de credential utilisable. Seules présences booléennes contrôlées :
aucune valeur extraite/affichée et aucun fichier de secret recherché.

L'agent ne va pas récupérer une clé depuis un fichier/conteneur, fabriquer un
JWT, activer signup, resetter un mot de passe ou écrire directement dans Auth.
Il faut rendre disponible une capacité Auth admin QA existante dans un runtime
serveur contrôlé, par l'opérateur, sans transmettre de secret dans le chat.
Si cela nécessite nouvelle clé/permission/config Auth globale, nouvel accord
obligatoire. Aucun compte fixture créé et aucun facteur révoqué en attendant.

### Verdicts au point d'arrêt ciblé

| Verdict | État |
|---|---|
| MFA_GUARD_SQL_INSTALLED_QA | PASS |
| MFA_GUARD_EXECUTE_SCOPE_LIMITED | PASS — nouveaux EXECUTE ciblés seulement, PUBLIC absent |
| MFA_GUARD_DEPLOYED_QA | PENDING_ACTIVATION — installé mais pas hook actif |
| MFA_GUARD_REST_BLOCK / MFA_GUARD_RPC_BLOCK | NOT_VERIFIED |
| MFA_EXISTING_SESSION_BLOCKED_DURING_RECOVERY | NOT_VERIFIED |
| MFA_GUARD_NO_PRIVILEGE_ESCALATION | SQL/ACL PASS ; preuve session réelle non acquise |
| MFA_GUARD_CROSS_TENANT | NOT_VERIFIED |
| MFA_GUARD_NO_DATA_LEAK | Anon/ledger privé PASS ; cas authentifiés non acquis |
| MFA_QA_FIXTURE_E2E | BLOCKED sur1+2 ; aucune recette destructive commencée |
| FOUNDER_REVOCATION | NOT_AUTHORIZED — aucune mutation Founder |

Ne pas déclarer les verdicts restants PASS à partir des tests structurels.
Le candidat métier figé et les10preuves PENDING_MFA restent inchangés.

Empreintes du delta installé (SQL/harnais, hors manifeste candidat840) :

| Artefact | SHA256 |
|---|---|
| 20261021092030_p6one_mfa_recovery_guard_qa.sql |9AD18C7BB326D4A520EACF77F4E942C21748998F5119F6236F17443A8D21DDC8|
| tests/v17-founder-mfa/recovery-guard.sql |3F047EEDACE8EAAD51219FC194680C960BB6C08A4C44430D2EEE34462A0B0EBB|
| scripts/verify-mfa-recovery-guard-qa.ps1 |01080E0DD27B656968AB06DB2E722C688DFFBB6B9303CF00175870C0103DF26C|

MD5 de `pg_get_functiondef` du garde réellement installé :
`d60b3e55ac037fb63f2e3ed45c76faa6` (identification de version, pas preuve
cryptographique d'intégrité). Parse AST PowerShell du harnais : PASS.
Contrôle post-installation :0quarantaine active,0paramètre de hook attaché au
rôle technique sur ce clone. Aucun FULL build/lint/typecheck ni preuve métier
stable rejoué : pas de delta au code applicatif candidat dans cette étape.

## Exception technique suivante — hook actif, credential manuel attendu

Cette section remplace le statut opérationnel des deux BLOCKER historiques
ci-dessus ; leurs constats restent conservés pour la traçabilité.

Après autorisation explicite, le seul paramètre appliqué est :

```sql
ALTER ROLE authenticator IN DATABASE p6one_business_completion_20261012a
  SET pgrst.db_pre_request = 'public.p6one_mfa_recovery_guard';
NOTIFY pgrst, 'reload config';
```

COMMIT PASS. Le script `scripts/activate-mfa-recovery-hook-qa.ps1` vérifie dans
la transaction les empreintes des attributs globaux des rôles, memberships,
ACL/RLS des relations, ACL/owner/config des fonctions, policies et ACL par
défaut : aucun autre changement. Aucun conteneur redémarré ou recréé.

Lecture effective de `pg_db_role_setting`, pour le couple exact
authenticator / p6one_business_completion_20261012a :
`pgrst.db_pre_request=public.p6one_mfa_recovery_guard`.
La connexion socket directe comme authenticator est refusée par peer auth ;
aucun mot de passe recherché et aucune règle d'authentification modifiée.

**Preuve runtime réelle après reload**, indépendante de l'installation SQL :
`HEAD http://127.0.0.1:56432/platform_plans?select=id&limit=0` (sans credential)
fait passer de0à1 le compteur pg_stat_statements de
`SELECT public.p6one_mfa_recovery_guard()` sous le rôle anon dans ce clone.
HTTP401 ensuite, selon les contrôles anonymes existants. Cette preuve démontre
l'exécution du hook avant une requête REST non-RPC ; elle ne démontre PAS un
refus de quarantaine pour un utilisateur authentifié.

### Contrat serveur pour injection manuelle

Composant : CLI Node serveur isolée `scripts/mfa-qa-auth-admin.mjs`.
Variable dédiée : **P6ONE_QA_AUTH_ADMIN_TOKEN**. Valeur brute du credential
admin Auth QA **déjà existant**, sur une ligne, sans préfixe Bearer. Ne pas créer
de clé, ne pas utiliser de credential production et ne jamais transmettre la
valeur dans le chat. Aucune variable NEXT_PUBLIC ni fallback vers une variable
générique de production.

L'opérateur renseigne seul le fichier local suivant (ignoré par `.env*` déjà
présent dans Git ; non chargé automatiquement par le frontend Next) :

`C:\projets\onepilot\.env.qa.mfa.local`

```dotenv
P6ONE_QA_AUTH_ADMIN_TOKEN=<VALEUR_QA_EXISTANTE_A_RENSEIGNER_MANUELLEMENT>
```

L'agent ne crée ni ne lit ce fichier. Pour charger et vérifier sans afficher
la valeur, lancer localement :

```powershell
cd C:\projets\onepilot
node --env-file=.env.qa.mfa.local scripts/mfa-qa-auth-admin.mjs --check
```

Attendu : `configured:true`, `adminAuthorized:true`. Aucun service à redémarrer :
chaque invocation recharge ce seul fichier dans son propre processus Node.
`--presence` vérifie uniquement la présence/forme, sans requête réseau ; cela
ne prouve pas l'autorisation admin. Ne pas afficher/lister l'environnement.

La vérification `--check` effectue exclusivement le GET admin officiel d'un UUID
synthétique, sans liste de comptes, sans facteur, sans mutation. Cible fixe
`http://127.0.0.1:56430`, chemin et méthode GET limités, redirects refusés,
timeout10s. Un404 avec code officiel user_not_found valide l'autorisation déjà
passée ; un401/403/404 générique ne la valide pas. Aucun payload utilisateur,
message d'erreur brut, header ou credential n'est retourné/logué. Les erreurs
transport sont neutralisées avant le SDK, qui pourrait sinon les imprimer.
Ce probe n'est pas encore un adaptateur de révocation/enrôlement branché.

### Verdicts de cette étape

| Verdict | Résultat |
|---|---|
| MFA_GUARD_HOOK_ACTIVE_QA | PASS — setting effectif + invocation REST mesurée |
| MFA_GUARD_NORMAL_USER_ALLOWED | PENDING_CREDENTIAL — session réelle nécessaire |
| MFA_GUARD_RECOVERY_USER_REST_BLOCKED | PENDING_CREDENTIAL |
| MFA_GUARD_RECOVERY_USER_RPC_BLOCKED | PENDING_CREDENTIAL |
| MFA_EXISTING_SESSION_BLOCKED_DURING_RECOVERY | PENDING_CREDENTIAL |
| MFA_GUARD_ANON_NO_DATA_LEAK | PASS sur appels anonymes documentés ; pas preuve authentifiée |
| MFA_GUARD_CROSS_TENANT | PENDING_CREDENTIAL |
| MFA_FIXTURE_RECOVERY_E2E | NOT_VERIFIED — aucune révocation commencée |
| FOUNDER_RECOVERY_READY | NO — fixture complète préalable non acquise |
| FOUNDER_REVOCATION | NOT_AUTHORIZED |

Nouveaux tests du probe :8/8PASS (mocks, pas recette Auth réelle), lint ciblé
PASS. Aucun rejeu des23+11tests MFA déjà acquis ni des gates candidat840.
Le credential reste à renseigner par l'opérateur, sans recherche de secret.

## Préparation entièrement automatisée de la saisie locale

Autorisation suivante reçue : création du fichier **sans valeur sensible**.
`C:\projets\onepilot\.env.qa.mfa.local` est maintenant créé avec exactement
`P6ONE_QA_AUTH_ADMIN_TOKEN=`. `git check-ignore -v --no-index` confirme la règle
préexistante `.gitignore:35:.env*` ; aucun ajout d'ignore nécessaire. Cette
autorisation remplace la consigne précédente de création manuelle, pas les
interdictions d'exposer/rechercher un secret ou de modifier Founder.

Source normale identifiée dans le code du dépôt :

- `supabase/functions/admin-user-lifecycle/index.ts` consomme côté serveur
  `SUPABASE_SERVICE_ROLE_KEY` via Deno.env ; aucun runtime de cette fonction
  dans la QA actuellement utilisable.
- Les anciens harnais `docs/v16-security/phase1a7/scripts/run-auth-smoke.mjs`
  et `run-local-app-integration.mjs` capturent le statut Supabase local dans
  leur processus et consomment `SECRET_KEY` ou `SERVICE_ROLE_KEY`. Ils ne sont
  pas exécutés : ils concernent d'autres environnements et mutent des comptes.
- Aucun `supabase/config.toml` à la racine ; le config présent dans
  `supabase-canonical` désigne `onepilot-v16-phase1a6-canonical`, pas le clone
  MFA QA. Ne pas y prendre un credential par confusion d'environnement.
- Le gateway QA existant est un simple transport, sans source admin. Dans le
  runtime Kong local existant, contrôles de **présence seulement** pour
  SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SERVICE_KEY / SUPABASE_SECRET_KEY /
  SERVICE_ROLE_KEY / SECRET_KEY : toutes absentes. Aucun Studio local en
  exécution comme source serveur alternative. Aucun fichier personnel, secret
  caché, historique shell ou navigateur consulté.

Le contrôle exact du fichier préparé retourne `configured:false`,
`adminAuthorized:false`, `MISSING_OR_INVALID_CREDENTIAL` ; c'est attendu pour
une valeur vide, et non une preuve d'échec du mécanisme Auth QA.

### Une seule intervention opérateur

Un helper de saisie masquée a été préparé, mais Windows refuse l'exécution des
scripts dans son contexte normal. Aucun abaissement persistant de politique
Windows ni lancement interactif avec bypass. Le harnais inutilisable a été
retiré ; aucun script supplémentaire à faire exécuter à l'opérateur.

Le fichier vide préparé est ouvert dans l'éditeur local. L'opérateur colle le
**JWT admin service_role existant de l'Auth QA local** après le signe égal et
enregistre (sans Bearer, ni anon/publishable, ni credential production). Aucune
valeur dans le chat. Le fichier ne sera pas affiché/lu dans les sorties de
l'agent : seul le processus serveur Node le chargera pour la commande exacte
déjà préparée. Aucun redémarrage de service.

Deux nouveaux tests CLI PASS : commande env-file avec placeholder non sensible
sans fuite stdout/stderr, arguments inattendus refusés sans refléter leur
contenu. Lint ciblé PASS. Les huit tests du probe déjà acquis ne sont pas
rejoués. Avant `configured:true` ET `adminAuthorized:true`, aucune recette
destructive ne commence.

Founder toujours interdit ; aucune donnée/NOVA/production/permission modifiée.

## Source admin QA — inspection technique autorisée suivante

**QA_AUTH_ADMIN_CREDENTIAL_SOURCE = EXISTING_KONG_REQUEST_TRANSFORMER**.
Raccord automatique effectué, puis commande exacte demandée PASS :
`configured:true`, `adminAuthorized:true`, `ADMIN_AUTHORIZATION_VERIFIED`.
Aucune saisie humaine nécessaire. Aucune valeur sensible dans le dossier.

Constats précis, aucune valeur sensible affichée :

- Dans `supabase_kong_p6one-v18-lot0-restore`, variable de chemin
  `KONG_DECLARATIVE_CONFIG=/home/kong/kong.yml`, aucun montage. Le fichier YAML
  réellement lu par un processus serveur contrôlé contient les sections
  `_format_version` et `services`, sans consumers/keyauth_credentials.
  **La première inspection des seuls consumers était insuffisante** : les
  JWT existants sont dans les plugins `request-transformer` des services.
  Inspection complète des valeurs internes, sans sortie brute :26occurrences
  JWT, dont13occurrences service_role représentant **un seul token distinct**.
  Exemple de chemin réel : `services[3].plugins[1].config.add.headers[0]` ;
  également replace.headers et replace.querystring. Aucun token/claim imprimé.
- Les noms de variables QA Auth/REST ne fournissent pas de clé admin : les
  paramètres de signature JWT ne sont pas des JWT admin réutilisables. Leurs
  valeurs ne sont ni affichées ni utilisées pour signer.
- Le vrai répertoire de travail local est dans le workspace de conversation :
  `lot0-local-restore/supabase/config.toml`, project_id exact
  `p6one-v18-lot0-restore`. Il ne définit ni service_role_key, ni secret_key,
  ni jwt_secret/signing_keys_path/anon_key personnalisés ; aucun env dédié
  trouvé à sa racine. `remote-apply` et la production ne sont pas utilisés.
- Le CLI installé est **2.105.0**. Son handler TypeScript `legacy.status`
  délègue au backend Go ; status charge la configuration. Le chargement appelle
  `generateAPIKeys()`, qui appelle `generateJWT("service_role")` si la clé
  n'est pas fournie, puis signe avec le mécanisme de signature configuré.
  **status n'a pas été exécuté** : cette voie pourrait dériver une clé alors
  que l'autorisation présente ne couvre que la réutilisation. Le JWT stocké
  dans le request-transformer, lui, est déjà existant : sa lecture/réutilisation
  respecte la portée explicitement autorisée.

Sources officielles versionnées vérifiées :

- [status.handler.ts](https://raw.githubusercontent.com/supabase/cli/v2.105.0/apps/cli/src/legacy/commands/status/status.handler.ts)
- [status.go](https://raw.githubusercontent.com/supabase/cli/v2.105.0/apps/cli-go/internal/status/status.go)
- [chargement config.go](https://raw.githubusercontent.com/supabase/cli/v2.105.0/apps/cli-go/pkg/config/config.go)
- [generateAPIKeys / generateJWT](https://raw.githubusercontent.com/supabase/cli/v2.105.0/apps/cli-go/pkg/config/apikeys.go)

Connecteur local préparé : `scripts/connect-mfa-qa-auth-admin.mjs`. Il ne lit
que la configuration déclarative précise du runtime local et vérifie d'abord
le binding Auth vers le clone exact ; aucune génération/signature, aucun appel
Auth mutateur. Il prend en charge consumers ET les valeurs JWT déjà présentes
des request-transformer add/replace headers/querystring, refuse les tokens de
session utilisateur et toute ambiguïté. Le décodage sert uniquement au choix
du candidat, **pas** à valider son autorité : le GET officiel sur Auth QA doit
réussir avant écriture du fichier ignoré vide préparé.

Résultat réel du raccord :

```json
{"source":"supabase_kong_p6one-v18-lot0-restore:/home/kong/kong.yml#existing_service_role_credential","configured":true,"adminAuthorized":true,"connected":true}
```

Commande exacte exécutée ensuite, résultat PASS :

```powershell
node --env-file=C:\projets\onepilot\.env.qa.mfa.local C:\projets\onepilot\scripts\mfa-qa-auth-admin.mjs --check
```

```json
{"configured":true,"adminAuthorized":true,"reason":"ADMIN_AUTHORIZATION_VERIFIED"}
```

Le fichier `.env.qa.mfa.local`, déjà ignoré par Git, est maintenant alimenté par
le processus serveur contrôlé ; ne plus l'ouvrir/imprimer dans les outils de
l'agent, les logs ou les preuves. Aucun fallback production. Six tests ciblés
du connecteur PASS, lint ciblé PASS ; aucun gate métier/candidat rejoué.

### Périmètre de cette reprise

Source existante et raccord/check fermés. Aucune capacité temporaire nouvelle
à créer, aucune émission à autoriser pour cette étape. Le credential n'est
jamais fourni au client. Aucun facteur/compte/session modifié ; aucune mutation
Auth/RBAC/RLS/DB, aucun service redémarré, production/Founder/NOVA intacts.

Cette réussite du probe ne valide ni les refus REST/RPC d'un compte en
quarantaine, ni une révocation/reenrollment : ces preuves fixture restent
distinctes et non acquises. Ne pas convertir le credential disponible en PASS
de recette E2E. Aucun élargissement à Founder.

Fixture E2E et preuves authentifiées restent NOT_VERIFIED ; aucune révocation,
aucune mutation Auth/DB/métier, aucun redémarrage. Founder toujours interdit.

## Recette destructive demandée — arrêt sur BLOCKER avant tout effet Auth

Autorisation reçue pour la fixture non-Founder uniquement. La recherche,
le raccord et le check admin ne sont PAS rejoués.

Préflight effectué une seule fois en transaction **READ ONLY** :

- Base exacte `p6one_business_completion_20261012a`.
- Hook effectif `public.p6one_mfa_recovery_guard` ; MD5 de définition inchangé
  `d60b3e55ac037fb63f2e3ed45c76faa6`. Preuve runtime antérieure conservée.
- `QA_AUTH_ADMIN_READY = PASS` acquis, code du probe/raccord non modifié ;
  aucun nouvel appel de contrôle admin.
- Ledger quarantaine :0ligne. L'inventaire initial des comptes marqués qa/
  fixture dans email ou metadata renvoie0candidat ; ce filtre n'est PAS une
  preuve d'absence de tout compte QA. Aucune fixture sélectionnée/créée avant
  l'arrêt de sécurité décrit ci-dessous.

### BLOCKER : parcours et adaptateurs recovery non raccordés

Constat source actuel, et non échec conjectural de l'Auth :

1. `src/app/login/page.tsx:81` : le bouton de perte de facteur exécute uniquement
   `setError(...)`. Il n'ouvre aucune demande de recovery persistante.
2. `src/lib/auth/mfaRecoveryExecution.ts:87-90` : orchestrateur explicitement
   UNWIRED. Aucun handler dans `src/app` / `src/lib/server` ne l'appelle.
3. `FixtureRecoveryPorts` déclare encore sans implémentation serveur réelle
   vérification d'autorité, challenge.claim atomique, quarantine.enforce,
   probes de tous les chemins, audit et adaptateur Auth destructif. Le probe
   credential fourni ne fait qu'un GET admin de contrôle.
4. `src/proxy.ts` vérifie l'AAL MFA habituel mais n'intègre pas l'état du ledger
   recovery. Le seul hook PostgREST ne vaut pas preuve de blocage UI/API.
   Aucun PASS UI/REST/RPC/quarantaine/concurrence déduit de cet examen statique.

**Impact :** impossible d'exécuter maintenant une recette du vrai parcours
demande → challenge persistant → quarantaine complète → révocation → nouvel
enrôlement. Un harnais qui supprimerait directement le facteur avec l'admin
credential contournerait le produit et ne fermerait pas cette preuve.

**Fix minimal à réaliser avant reprise :** brancher demande/handlers serveur
sur les ports existants, stockage transactionnel du challenge lié/expirant/
usage unique, gate recovery UI/API et reprise d'enrôlement ; connecter l'adaptateur
Auth officiel à la fixture seulement. Aucun élargissement Founder, RBAC ou
module métier. Tests ciblés puis reprise de cette seule recette.

**Risque :** aucun effet irréversible effectué. Poursuivre directement avec
deleteFactor sans ces protections produirait une preuve trompeuse et risquerait
un retrait de facteur avant protection effective de tous les accès.

**Autorité :** le raccord local MFA relève du développement déjà autorisé.
Tout éventuel DDL/grant/config supplémentaire hors exceptions déjà accordées
devra être spécifié avant application ; aucun de ces changements n'est fait ici.
Aucune autorisation Founder demandée à ce stade.

| Verdict | État réel |
|---|---|
| MFA_GUARD_HOOK_ACTIVE_QA | PASS — config/définition inchangées et preuve runtime acquise |
| QA_AUTH_ADMIN_READY | PASS — acquis conservé, pas de rejeu |
| FIXTURE_QA_NON_FOUNDER_SELECTED | NOT_SELECTED — arrêt avant création/mutation |
| MFA_FIXTURE_RECOVERY_E2E | BLOCKED_UNWIRED_FLOW — NOT_RUN |
| MFA_GUARD_REST_BLOCK / MFA_GUARD_RPC_BLOCK | NOT_VERIFIED sur fixture réelle |
| MFA_EXISTING_SESSION_BLOCKED_DURING_RECOVERY | NOT_VERIFIED |
| MFA_OLD_FACTOR_REJECTED / MFA_NEW_FACTOR_ACCEPTED | NOT_RUN |
| MFA_ACCESS_RESTORED_AFTER_RECOVERY | NOT_RUN |
| MFA_AUDIT / MFA_CROSS_TENANT | NOT_VERIFIED E2E |
| MFA_ROLE_UNCHANGED / MFA_PERMISSIONS_UNCHANGED / MFA_TENANT_UNCHANGED | Aucune mutation ; comparaison E2E NOT_RUN |
| MFA_NO_SECRET_EXPOSURE | Aucune valeur sensible affichée dans ce préflight ; recette E2E NOT_RUN |
| FOUNDER_RECOVERY_READY | NO |

Aucun facteur/compte/session/Auth/membership/rôle/grant/RLS, service, NOVA ou
production modifié. Pas de suite technique globale ni preuve stable rejouée.
