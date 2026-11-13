# MFA Production Hardening — checkpoint final du 22 octobre 2026

## Verdict et frontière

`P6ONE_MFA_PRODUCTION_HARDENING_PASS`

Portée : architecture et exploitation démontrées sur la seule cible locale jetable
`p6one_mfa_production_like_20261022`. Ce verdict n'est NI un déploiement NI une
certification de la configuration de la production réelle, qui n'a pas été consultée.

- BLOCKER = 0 ; MAJOR = 0 dans le périmètre de ce lot.
- Freeze antérieur conservé : `P6ONE_HOME_ADMIN_COMMERCE_PROJECT_QUALITY_TRUE_E2E_FREEZE_PASS`.
- Aucun rejeu des preuves métier, du Founder, de la fixture QA historique, du
  gateway, du credential QA, de WBS, de RACI ou de NOVA.
- Aucun changement de rôle/permission/RLS métier, de données métier ou de clone QA figé.
- Aucun commit, push ou déploiement. Working tree dirty préexistant préservé.
- Prochain lot : RESSOURCES / RH. NON COMMENCÉ. STOP après ce checkpoint.

HEAD de référence : `cea7fc9e2d0028075e30b641daaf6283f7190745`.
Empreinte historique source969 du freeze :
`FC123A3F7567B6D1E3621F629DD6E78D8940E80F70D93B4A189E06914CAACF81`.
Elle reste historique, pas présentée comme l'empreinte des nouveaux deltas MFA.

Analyse d'impact par empreintes, manifeste840 + delta canonique vers969 :
965fichiers identiques ; seuls4anciens fichiers diffèrent :
`src/app/api/mfa-recovery/[action]/route.ts`,
`src/lib/server/auth/mfaRecoveryRuntime.ts`, `src/proxy.ts` et
`tests/v17-founder-mfa/recovery-contract-v1.test.ts`. Tous sont dans le périmètre
MFA directement revalidé. Aucun fichier métier gelé n'a dérivé.

Manifeste final des 22 fichiers MFA :
`1f0c2980fb44ed1675c504e74a36873fd1e533bebadf65e64172933fc0a6a6f6`.
Les empreintes fichier par fichier sont dans le manifeste de preuves, pas dans Git.

## Classement de fermeture

| Classe | Périmètre | Résultat |
|---|---|---|
| ALREADY ACQUIRED | Recovery QA transactionnel, fixture serveur et Founder, challenge/codes, sécurité et freeze métier | Conservé, non rejoué |
| REQUIRED BEFORE PROD | Binding explicite serveur/DB, portage canonique, délai24h, limiteur durable, autorité indépendante, sessions, notifications, audit | Implémenté et démontré production-like ci-dessous |
| ENVIRONMENT ADMISSION BEFORE LIVE | Injection des secrets réels, autorités nommément désignées, transport/scheduler réel et supervision, durée de rétention approuvée | Checklist de déploiement obligatoire ; aucune valeur/personne inventée, aucun accès production |
| OPTIONAL POST-LAUNCH | Dashboard dédié, canaux additionnels, enrichissement graphique | Hors lot, pas de dette structurelle MFA substituée à une exigence de sécurité |

Le précédent checkpoint NOT_READY est supersédé par ce document : les écarts SQL,
limitation durable, livraison et assisted recovery ne sont plus déclarés manquants.
Les choix d'exploitation réels ne sont pas prétendus installés en production.

## Architecture livrée et menaces couvertes

Le moteur acquis reste unique : `scripts/lib/mfa-production-sql.mjs` porte
mécaniquement les deux sources SQL acquises, sans les modifier. Leur empreinte
combinée normalisée est verrouillée :
`6fdf5672d0432fc95bc421f0a3f520815573a0e2f9888ca335f715ff80adfb81`.
Toute dérive demande une revue, pas un fallback. Le SQL émis ne contient ni nom de
base QA, ni branche5min, ni horloge de test. Paramètres database/authOrigin/
retentionDays obligatoires ; transaction d'installation et refus de rejouer sur
un ledger existant. L'installateur fourni ne vise que la cible jetable nommée.

Le port ajoute `scripts/sql/mfa-production-settings.sql` et
`mfa-production-hardening.sql` : configuration explicite, wrapper technique du
moteur canonique, compteurs durables, autorités, livraison et rétention.

| Menace | Contrôle |
|---|---|
| Config QA injectée / feature flag manquant | Runtime production imposé par NODE_ENV/VERCEL_ENV/politique explicite, refus QA avant lecture de credential, configuration invalide503, gate non désactivable par retrait du flag |
| Mauvaise base/origine/hook | Attestation DB à chaque opération, base/origine/policy/version/délai/hook effectifs ; pas de cache de décision |
| Dérogation délai | CHECK DB86400 et politique serveur constante ; requested_at explicite, approbation assisted redémarre24h complètes |
| Force brute / sharding tenant/action | Admission serveur dans un RPC commité séparé avant le fournisseur/handler, UPSERT atomique par compte/classe, classes partagées ;120 lectures/min,20 approbations/15min,5 autres tentatives/15min ; inconnus refusés |
| Sessions anciennes / accès REST direct | Pre-request canonique, quarantaine et vérification des sessions Auth réelles ; REST et RPC directs bloqués avec ancien token, même après recovery si session révoquée |
| Auto-approbation / Admin organisationnel | Autorité plateforme active indépendante du sujet + identité vérifiée, ou code préincident, ou bootstrap exceptionnel exact et audité ; aucune autorité métier implicite |
| Rejeu / concurrence | Défi lié au compte/tenant/recovery, hash/expiration/usage unique, transactions/locks acquis, finalisation interdite avant nouveau facteur vérifié |
| Énumération | Identifiant absent et autre compte ont même statut404/message public ; erreurs techniques non exposées |
| Exfiltration / redirects | SDK privilégié limité aux routes Auth officielles/logout/RPC canonique et origine liée ; transport notification distinct, HTTPS et origine épinglée, redirections refusées |
| Perte / doublon notification | Outbox transactionnelle, claim SKIP LOCKED par20, lease2min, backoff,5 essais bornés, idempotency-key stable, ACK seulement après acceptation transport |
| Audit altéré / secret journalisé | Append-only, ACL privées/owner/search_path vérifiés, payloads allowlistés, inventaire de rétention sans purge applicative |

Fonctions privées non exécutables par anon/authenticated/service_role ; seul le
wrapper contrôle est exécutable par service_role. Le garde public expose uniquement
un refus/void, aucune donnée ni mutation métier. Pas de nouveaux droits métier.
SECURITY DEFINER est limité au contrôle/garde et propriétaire postgres avec
search_path=pg_catalog ; pas de recherche dynamique de code utilisateur.

## Preuves et gates finaux

Répertoire des preuves (hors dépôt et sans secrets) :
`C:\Users\moham\OneDrive\Documents\ChatGPT\P6ONE SaaS V18 — CANONICAL PLATFORM REFOUNDATION 2\qa-20261014`.

| Preuve | Résultat / référence |
|---|---|
| E2E production-like |66/66PASS, `integration-mfa-production-hardening-20261022.json`, stage complete ; première tranche41 puis25restants, pas deux runs complets |
| Handler réel | NextRequest/NextResponse et handler MFA réel ; sessions/TOTP/OTP officiels GoTrue réels, PostgreSQL17.6 et PostgREST14.12 ; transport logique HTTPS mappé uniquement vers les ports loopback isolés par l'adaptateur de test |
| Politique24h | Politique réelle86400 ; horloge privée contrôlée par le runner avance logiquement, jamais un paramètre HTTP ; trop tôt refusé, attente après approbation vérifiée |
| Livraison | Transport HTTP local avec reçu durable/idempotence, panne/backoff/crash après acceptation repris ; aucun message externe ; worker `runNotificationBatch` réel prouvé sur un batch séparé accepté |
| Tests unitaires hardening |20/20PASS (14politique/frontière +6portage/livraison/worker) |
| Contrats directement impactés |2/2PASS : authentification/origin/body du handler et runtime admin ; pas de rejeu des suites métier |
| SQL |`MFA_PRODUCTION_SQL_TESTS=PASS_ROLLED_BACK` : ACL effectives/owner/path/hook, contraintes24h, classes/reset limiteur, fenêtre bootstrap et absence de fausse autorité |
| Correspondance installation |13corps de fonctions installés comparés au SQL final ; aucun reset/reconstruction du ledger |
| Typecheck complet |PASS, `typecheck-mfa-production-hardening-20261022.log` |
| Lint global qualifié |804fichiers vs790 ;364erreurs/60warnings historiques inchangés ; comparaison exacte de toutes les propriétés des messages/positions :0ajout,0suppression ; script de scellement ajouté ensuite lint cibléPASS |
| Build indépendant |PASS, `build-mfa-production-hardening-20261022.log`, P6ONE_FINAL_BUILD=1 dans `.next-business-final` ; aucun cache/service QA3002 touché |
| Bundles clients |170chunks contrôlés : pas de credential technique de test ni noms de credentials serveur interdits |
| Diff / nouveaux fichiers |git diff --check PASS ; absence de whitespace final contrôlée aussi sur les22fichiers du manifeste, y compris untracked |
| Manifeste |`manifest-mfa-production-hardening-20261022.json` + `runtime-seal-mfa-production-hardening-20261022.json` + `lint-comparison-mfa-production-hardening-20261022.json` |

Le lint brut reste exit1 à cause de la dette historique : aucun ignore, règle
retirée, suppression ou masquage. Le PASS porte sur ZERO NEW LINT REGRESSION.
La passe typecheck finale a été réenregistrée parce que sa sortie précédente
n'était plus récupérable ; aucune suite QA/business n'a été relancée pour cela.

### Matrice de sortie

| Verdict | État | Preuve principale |
|---|---|---|
| MFA_PROD_ENV_SEPARATION | PASS | tests frontière + attestation réelle |
| MFA_PROD_FAIL_CLOSED | PASS | mauvaise config DB : REST403/handler503 ; flags insuffisants |
| MFA_PROD_24H_POLICY | PASS | requested_at/ready_at, trop tôt refusé, assisted24h |
| MFA_PROD_RECOVERY_CODES | PASS |256bits, affichage unique/hash, régénération/révocation, code consommé rejeté |
| MFA_PROD_ASSISTED_RECOVERY | PASS | OTP identité effectivement délivré localement/vérifié, approbation indépendante |
| MFA_PROD_INDEPENDENT_AUTHORITY | PASS | auto-approbation/Admin refusés ; plateforme active et bootstrap borné |
| MFA_PROD_RATE_LIMITING | PASS | burst/concurrence/classes/account/tenant/window/reset, erreurs fournisseur comptées |
| MFA_PROD_NOTIFICATIONS | PASS | sept événements requis, reçus locaux, ACK/backoff/lease/idempotence, vrai batch privé |
| MFA_PROD_AUDIT_RETENTION | PASS | append-only, ACL, inventaire configurable, legal hold, pas de purge utilisateur |
| MFA_PROD_SESSION_SECURITY | PASS | session révoquée bloquée avant/après, nouvelle sessionAAL2, REST/RPC restaurés |
| MFA_PROD_ENUMERATION_RESISTANCE | PASS | autre compte/inexistant indistinguables ; erreurs contrôlées |
| MFA_PROD_NO_PRIVILEGE_ESCALATION | PASS | snapshots habilitations identiques, frontière org/platform, contrôle RPC privé |
| MFA_PROD_NO_SECRET_EXPOSURE | PASS | audit/outbox/payloads/bundles contrôlés ; valeurs privées hors Git/rapports |
| MFA_PROD_PRODUCTION_LIKE_E2E | PASS |66preuves réelles et corps SQL/horloge finale vérifiés |

`PROD_LIKE_ACCEPTS_QA_CREDENTIAL = FAIL_EXPECTED` et
`PROD_LIKE_ACCEPTS_QA_DELAY = FAIL_EXPECTED` proviennent des injections synthétiques
de configuration refusées : aucun vrai credential QA/production n'a été lu/envoyé.
`PROD_LIKE_ACCEPTS_QA_DATABASE = FAIL_EXPECTED` ;
`PROD_LIKE_FAILS_CLOSED_ON_INVALID_CONFIG = PASS`.

## Runbook opérateur — admission et incident

### Configuration et mise en service autorisée séparément

Configuration explicite côté serveur (noms/placeholders seulement) :

```text
NODE_ENV=production
P6ONE_MFA_RECOVERY_ENVIRONMENT=production
P6ONE_MFA_RECOVERY_ENABLED=1
NEXT_PUBLIC_SUPABASE_URL=<ORIGINE_HTTPS_APPROUVEE>
P6ONE_MFA_RECOVERY_AUTH_ORIGIN=<MEME_ORIGINE_HTTPS_APPROUVEE>
P6ONE_MFA_RECOVERY_DATABASE=<BASE_APPROUVEE>
P6ONE_MFA_RECOVERY_SECURITY_DELAY_SECONDS=86400
SUPABASE_SERVICE_ROLE_KEY=<INJECTION_SERVEUR_GESTIONNAIRE_SECRETS>
P6ONE_MFA_NOTIFICATION_ENDPOINT=<ENDPOINT_HTTPS_TRANSPORT_APPROUVE>
P6ONE_MFA_NOTIFICATION_ORIGIN=<ORIGINE_HTTPS_DU_TRANSPORT>
P6ONE_MFA_NOTIFICATION_TOKEN=<CREDENTIAL_TRANSPORT_DISTINCT>
```

Aucune variable QA ni credential prod dans preview, client, fichier versionné ou
rapport. NEXT_PUBLIC est figé au build : contrôler la concordance build/runtime.
Ne pas publier un serveur Node en NODE_ENV=development comme production.
Restreindre les accès opérateur à l'injection/rotation des secrets ; les valeurs
ne sont jamais passées comme preuves dans un ticket ou en stdout.

1. Autorisation de déploiement distincte, sauvegarde et liste explicite de cible,
   propriétaire, version Auth/PostgREST, critères de retour arrière et approbateur.
2. Produire le bundle avec l'export `productionRecoverySql({database,authOrigin,
   retentionDays})` après revue des trois valeurs. `retentionDays` n'a pas de
   défaut ;7jours dans la cible est une valeur TEST, pas une durée réglementaire.
   Refuser dérive des sources et ledger existant. Ne jamais appliquer aveuglément
   les migrations QA ni utiliser l'installateur jetable pour une base réelle.
3. Installer le SQL revu dans la seule base approuvée, vérifier ACL effectives,
   owner/search_path et configuration explicite. L'unique hook est
   `public.p6one_mfa_recovery_guard`, avec paramètre authenticator limité à cette
   base et reload PostgREST approuvé. Ne pas supprimer le garde pour dépanner.
4. Auth réel doit fournir TOTP enroll/verify et OTP d'identité compatible UI,
   SMTP/transport approuvés, redirect/origines liés. Tester la configuration avec
   un compte de contrôle autorisé, jamais un compte client sans consentement.
5. Le RPC deployment doit confirmer database/auth_origin exacts, production,
   policy_version=mfa-production-v1, delay_seconds86400, hook réel et limiteur.
   Si attestation échoue : pas d'activation/accès de secours fail-open.
6. Scheduler privé approuvé, Node compatible exécution TypeScript native :
   `node --experimental-strip-types scripts/mfa-production-notifications.mjs --once`.
   Chaque batch est borné à20. Variables injectées côté serveur uniquement,
   aucun endpoint public admin à créer. Le transport doit dédupliquer
   Idempotency-Key et confirmer une acceptation durable avant réponse2xx.
7. Superviser les jobs PENDING/FAILED, oldest available_at, attempts>=5 et
   baux expirés ; alerte opérateur et investigation par recovery_id/audit_id.
   Une indisponibilité ne doit ni produire un succès fictif ni lever quarantaine.
   La livraison externe finale reste la responsabilité du transport agréé ; la
   preuve locale couvre la chaîne jusqu'à acceptation durable, pas un inbox réel.

### Autorités, Founder unique et codes

- Assisted : utilisateur authentifié → identité par canal officiel → autre
  Platform Authority déjà habilitée, active et MFA vérifié → approbation →24h →
  challenge → révocation officielle/réenrôlement. Un Admin organisationnel n'est
  jamais implicitement cette autorité ; aucun rôle créé par ce mécanisme.
- Codes : générer sous MFA récent, affichage une fois, conservation utilisateur
  indépendante de l'Authenticator/session, usage unique. Régénérer révoque les
  anciens. Aucun code créé après incident ne constitue une preuve rétroactive.
- Éviter le single point of recovery au lancement : confirmer les codes
  préincident conservés et désigner une seconde autorité réelle indépendante ou
  une procédure opérateur plateforme habilitée. Les règles sont implémentées et
  testées ; aucune personne fictive ou habilitation réelle n'est créée ici.
- Founder unique sans preuve préexistante : quarantaine maintenue, escalade
  explicite au propriétaire de plateforme ; revue d'identité indépendante de la
  simple session compromise et justification d'absence d'autre autorité.
  Autorisation exceptionnelle exacte compte/recovery_id, références opérateur/
  approbation et expiration bornée26h dans le registre privé bootstrap, jamais
  bouton Admin ni auto-approbation. Respecter24h et fenêtre de réenrôlement.
  Sans preuves/autorisation nominative suffisantes : REFUS, pas de bypass.

### Sessions, panne et retour arrière

Les accès métier exigent le garde au-delà de la validité cryptographique JWT.
Pendant recovery, stale token/session reste bloqué. Après révocation officielle,
la session Auth absente ne redevient pas valable quand la quarantaine est levée.
La nouvelle session est obtenue par connexion normale et nouveau TOTP,AAL2.
Aucun rôle/claim métier modifié. Ne pas assimiler une simple suppression cookie
à une invalidation des JWT déjà émis ; c'est la vérification serveur session_id
qui ferme ce risque ([documentation sessions](https://supabase.com/docs/guides/auth/sessions)).

Avant révocation, annulation/expiration n'autorise pas automatiquement l'ancien
accès : préserver la quarantaine, inspecter état/audit et reprendre sous autorité.
Après révocation, ancien secret irrécupérable par le produit : ne pas restaurer
un facteur perdu/ancien dump Auth. Reprendre le nouvel enrôlement ou une nouvelle
récupération autorisée ; ne jamais lever quarantaine avant vérification effective.
Panne Auth/DB/session : état conservateur, pas de faux succès, reprise à l'état
serveur ; incidents rapprochés par recovery_id, aucun TOTP/token dans les logs.

Rollback de release : conserver ledger/quarantaine/audit/guard et compatibilité
DB ; ne revenir qu'à un binaire compatible avec ces contrôles. À défaut, fermer
les accès métier et corriger/reprendre ; jamais désactiver le hook pour rouvrir.
Rotation de credentials après incident via gestionnaire et mécanismes Auth
approuvés, validation de l'impact sessions, pas de JWT utilisateur fabriqué.

### Audit et conservation

Investiguer dans le schéma privé sous autorité technique : recovery_id,subject,
tenant,initiator/approver, transitions, sessions, événements et livraison. Le
service applicatif n'a pas un accès direct aux tables privées. Export incident
réservé à une procédure opérateur autorisée, minimisé et sans secrets.
`retention_inventory` fournit éligibilité à l'archivage et legalHold ; aucune
purge applicative, suppression standard refusée, historique append-only conservé.
Avant production publique, le propriétaire sécurité/juridique fixe une durée
explicite et les obligations d'archivage/effacement ; aucune durée légale française
inventée ici. Toute purge/archive privilégiée future exige procédure approuvée
sans désactiver opportunistement les triggers d'audit.

## État final de la cible et écart UX

Cible jetable conservée, conteneurs arrêtés/récupérables : DB,Auth,REST,Mailpit,
serveur privé de template OTP et ancien Auth arrêté pour rollback. Données
synthétiques et historique d'audit conservés. Horloge finale restaurée à
clock_timestamp(), aucun test-clock dans le bundle de livraison. Secrets
techniques de test hors Git dans le répertoire temporaire local privé ; aucune
valeur incluse dans ce document/manifeste/logs. Pas de nettoyage destructif.

`PROFILE_MENU_CONTENT_OVERLAY = MINOR_POST_FREEZE`.
Diagnostic statique Topbar : panneau right-0/top-full/w-72, fermeture extérieure
existante. Une simple réduction de largeur/offset ne prouve pas la résolution du
masquage vertical ; correction significative toucherait le header gelé et
nécessiterait une recette visuelle dédiée. Aucun changement Topbar dans ce lot,
pas de faux PASS visuel. Non bloquant selon classification utilisateur.

## Checkpoint de reprise

- Verdict MFA production-like : PASS ; BLOCKER0 / MAJOR0.
- État code : HEAD ci-dessus +22fichiers MFA hashés ; dette/dirty tree préexistants
  intacts, aucun commit artificiel pour masquer cet état.
- Preuves :66intégration +20unitaires +2contrats +SQL ; gates finauxPASS,
  signatures lint historiques inchangées ; cible arrêtée récupérable.
- Freeze métier antérieur conservé, aucun chantier UI/métier rouvert.
- Reste d'admission réelle : secrets/transport/scheduler/origines réels,
  autorités humaines et rétention approuvées, monitoring/runbook exercé dans
  l'environnement de déploiement après autorisation. Pas de nouvelle architecture MFA.
- MINOR différé : menu profil. Prochain lot = RESSOURCES / RH, NON COMMENCÉ.
- STOP.
