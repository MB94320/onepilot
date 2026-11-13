# MFA Founder unique — revue et exécution du bootstrap QA

## Clôture QA et suite

Bootstrap Founder terminé une seule fois selon l'autorisation explicite.
L'interaction Authenticator du propriétaire est corroborée par nouveau facteur
vérifié/COMPLETED, session normale et UI finale/F5. Aucun ancien code/seed/QR
recopié pour fabriquer une preuve. La réserve d'inspection visuelle automatisée
QR a été explicitement acceptée et le parcours humain a abouti ; aucune nouvelle
révocation ni replay demandé.

Les dix preuves métier suspendues à l'accès sont fermées. Le livrable utilise
Inès avec ses droits métier préexistants, pas un élargissement des droits Founder.
Gates techniques finaux PASS ; verdict QA TRUE E2E et manifeste dans
`P6ONE_FUNCTIONAL_FREEZE_CANDIDATE_20261021.md`.

Ce bootstrap exceptionnel ne devient pas un reset MFA générique. Prochaine
étape de sécurité : adaptation production24h/notifications/runbook et seconde
autorité indépendante désignée, sans promotion production implicite ni création
arbitraire d'une personne/clé/grant.

## État final Founder QA — COMPLETED

Demande `bc9091da-397b-400c-86c9-4dd8f24a9f29` terminée le21/10 à17:16:05Z.
Ancien facteur absent, anciennes sessions absentes, nouveau facteur vérifié,
permissions canoniques inchangées. Douze événements d'audit/outbox. Le
propriétaire confirme sa session normale ; Chrome montre « Accès rétabli »
avant/après F5. Aucun rejeu de recovery, aucune autre révocation.
QR/TOTP humains non capturés. Les statuts « en cours » ci-dessous sont historiques.

## Historique : autorisation finale reçue — récupération QA en cours

Dernier point : demande bc9091da-397b-400c-86c9-4dd8f24a9f29 en état
REENROLLMENT_REQUIRED. Révocation officielle de l'ancien facteur confirmée,
anciennes sessions absentes après sign-out global, droits inchangés,
quarantaine maintenue. Chrome `/login` exige le mot de passe normal, non
autorempli. Aucun secret lu ; aucune session créée artificiellement.
Intervention humaine de connexion nécessaire avant de pouvoir présenter le QR.
Ne pas rejouer la révocation ; reprendre directement nouvel enrôlement après
connexion normale. Aucun PASS Founder complet ni freeze à ce stade.

Le propriétaire a accepté explicitement la réserve UI et autorisé l'opération
Founder QA, pas la production. Approbation privée, audit/outbox et demande
`bc9091da-397b-400c-86c9-4dd8f24a9f29` enregistrés. Quarantaine active,
snapshot permissions identique ; délai QA17:02:51Z→17:07:51Z.
La mention FOUNDER_RECOVERY_READY=NO ci-dessous est l'état historique avant
cette nouvelle décision ; aucun PASS complet n'est encore prononcé.

## Historique avant autorisation : Founder toujours exclu

Mise à jour après l'exception Auth QA : les flags TOTP sont activés et les
fixtures de sécurité API passent, dont restauration REST/RPC, ancien token
rejeté, concurrence, code préémis, outbox et audit. L'obstacle fournisseur422
ci-dessous est résolu et conservé uniquement comme historique.

Réserve actuelle : parcours Chrome intégral QR/TOTP de fixture non prouvé ;
seul le smoke d'entrée/rechargement est acquis. L'automatisation de transfert
de credentials a été refusée par auto-review ; aucun contournement déployé.
`FOUNDER_RECOVERY_READY = NO` pour une recette sans réserve. Une acceptation
explicite de la réserve et une autorisation Founder restent nécessaires avant
de substituer le contrôle UI humain au dernier contrôle UI de fixture.

Séquence prévue, non exécutée : approbation bootstrap liée au compte affiché et
à une demande unique ; start depuis session normale ; quarantaine ; délai QA
5min ; challenge≤10min à usage unique ; révocation officielle du seul facteur
vérifié **ONEPILOT Authenticator** (créé le13/09/2026) ; sign-out global vérifié ;
réauthentification normale ; QR neuf et TOTP saisi par le propriétaire ; contrôle
du nouveau facteur/session, snapshot permissions identique, levée de quarantaine
et audit/outbox. Aucun rôle/grant/membership ne change.

Avant révocation : annulation possible, ancien facteur intact ; la quarantaine
ne se lève pas automatiquement. Après révocation : ancien secret non restaurable,
ancien facteur inutilisable ; seul nouvel enrôlement vérifié permet de reprendre.
En cas d'incertitude : quarantaine maintenue et réconciliation, jamais faux succès.

Le workflow MFA est implémenté et appliqué au clone QA, mais la recette non-Founder
est arrêtée avant toute révocation : Auth QA répond HTTP422
`mfa_totp_enroll_not_enabled`. Ses paramètres TOTP ENROLL et VERIFY valent false.
Exception de configuration/remplacement du seul Auth QA nécessaire avant reprise.
Voir le début de `P6ONE_MFA_ACCOUNT_RECOVERY_V1.md` pour les preuves et effets exacts.

La table privée d'autorisation bootstrap contient zéro ligne. Aucun facteur,
session, claim, rôle, permission ou compte Founder n'a été modifié.
**FOUNDER_RECOVERY_READY = NO** ; aucune autorisation finale Founder demandée
avant la réussite de la fixture complète. Les assertions historiques ci-dessous
décrivent leur étape de revue, pas une certification du nouveau code.

21/10/2026 — **PRINCIPLE_APPROVED / QA_FIXTURE_AUTHORIZED / FOUNDER_REVOCATION_NOT_AUTHORIZED**.

Le candidat HOME/ADMIN/COMMERCE/PROJECT/QUALITY est conservé. Aucun facteur,
compte, rôle, grant, policy, session ou conteneur n'a été modifié pour cette étude.
Décision suivante du propriétaire : implémentation et recette destructive sur
fixture QA autorisées ; aucune révocation Founder autorisée. L'interdiction
explicite des changements de rôle/grant/RLS reste applicable.

## 1. Décision de sécurité et limite fondamentale

L'absence d'autorité indépendante est un fait confirmé par le propriétaire,
pas une nouvelle permission. Ni le mot de passe P6ONE seul, ni une session AAL1,
ni la maîtrise du poste local, ni l'accès Git/Docker, ni une case « identité
vérifiée » ne prouvent seuls la légitimité d'une récupération Founder.

**Stratégie proposée : cérémonie exceptionnelle de contrôle plateforme**, hors
UI Admin tenant, avec preuve préalable de propriété infrastructure et
réauthentification forte de son propriétaire. Cette racine de confiance serait
le contrôle d'infrastructure/fournisseur déjà existant, pas une nouvelle autorité
P6ONE inventée. Son existence et sa méthode de vérification restent **NOT_VERIFIED**.
Ne pas assimiler un accès Docker local à une identité vérifiée.

Si aucun contrôle indépendant du facteur perdu ne peut réellement être démontré,
le bootstrap reste bloqué. Le logiciel ne peut pas fabriquer la preuve absente.
Il faudra alors une vérification de propriété par le canal infrastructure
existant approprié, choisi et validé par le propriétaire, sans nouvelle
dépendance externe présumée ni transfert de secret à l'agent.

## 2. Constats vérifiés dans le dépôt

- `src/lib/auth/mfaFlow.ts` utilise les opérations officielles enroll, challenge,
  verify et unenroll. Pas de recovery ledger ou de bootstrap.
- `src/components/profile/MfaSecurityPanel.tsx` ne propose l'enrôlement que
  lorsqu'aucun facteur n'est vérifié ; le login sélectionne le premier TOTP.
  Le parcours de facteur de secours nécessite donc une adaptation MFA ciblée.
- `src/lib/server/admin/context.ts` et le registre canonique
  `is_platform_superadmin` distinguent plateforme et Admin tenant. Aucun droit
  de reset MFA ne doit être déduit du seul rôle Admin.
- `src/proxy.ts` impose AAL2 si `nextLevel === aal2`. Après perte/suppression du
  dernier facteur vérifié, cette condition seule n'est pas une quarantaine.
- Le code applicatif inspecté ne fournit pas d'adaptateur Auth admin privilégié
  de récupération. Aucun secret/env n'a été lu pour en créer un.
- Le SDK installé n'expose pas d'API recovery codes dans son implémentation
  inspectée. Aucun upgrade n'a été effectué ; ne pas conclure pour toutes les
  versions du fournisseur à partir de ce constat local.

## 3. Deux circuits distincts

| Circuit | Preuve et autorité | Ordre / limite |
|---|---|---|
| Normal, facteur de secours accessible | Utilisateur propre compte, vérification fraîche du facteur restant, AAL2 | Enrôler et vérifier le remplacement **avant** suppression de l'ancien |
| Normal assisted, tous facteurs perdus | Vérification d'identité approuvée par autorité plateforme indépendante déjà habilitée, réauthentifiée AAL2 | Interdit en auto-approbation ; Admin tenant insuffisant ; protocole d'identité à valider |
| Bootstrap initial exceptionnel | Propriété infrastructure vérifiée + authentification forte opérateur/propriétaire + accord explicite + contrôles ci-dessous | Pas de bouton générique ; une demande bornée QA ; aucune exécution tant que les prérequis sont absents |

Les codes de secours ne sont pas retenus comme preuve de l'incident actuel.
Pour l'avenir, privilégier le support réel de facteurs indépendants existant
chez le fournisseur ; évaluer ensuite les recovery codes supportés par la stack
effective, plutôt que créer un second moteur d'authentification non éprouvé.
Un code éventuel sera affiché une fois, hashé, révocable et consommé atomiquement.

## 4. Architecture cible minimale, non déployée

1. **Demande liée au sujet** : session normale réauthentifiée côté fournisseur,
   pas de recherche publique par email ni possibilité de changer le sujet depuis
   le navigateur. Identifiant opaque de demande lié à environnement, projet Auth,
   compte et contexte tenant ; état serveur relisible après F5.
2. **Dossier privé de récupération**, non exposé via Data API : motif, preuve de
   l'absence d'autre autorité (registre et enrôlements relus au moment d'exécuter),
   références de vérification de propriété et approbation humaine, état et délais.
   Le statut de membre du registre ne prouve pas à lui seul que cette personne
   possède un facteur utilisable ; les deux conditions sont distinctes.
3. **Exécuteur exceptionnel plateforme**, absent des bundles/routes publiques :
   utilise uniquement les opérations officielles Auth. Préférence pour une
   intervention consciente via l'outillage fournisseur déjà habilité, si celui-ci
   existe pour la QA ; sinon un adaptateur serveur privilégié nécessiterait une
   revue et une autorisation séparées. Aucun nouveau secret n'est présumé fourni.
4. **Quarantaine durable du sujet**, indépendante du nombre de facteurs : aucun
   accès métier tant que le remplacement n'est pas vérifié. Doit couvrir pages,
   API, RPC, accès REST directs et anciens jetons. Une redirection frontend,
   `localStorage`, un drapeau client ou une liste en mémoire ne suffisent pas.
   Le canal de réenrôlement ne donne accès qu'au propre compte, pas aux données
   métier. En cas de panne, rester bloqué plutôt que rétablir AAL1.
5. **Journal append-only** : événements liés à la demande et aux réponses Auth,
   intention enregistrée avant chaque effet irréversible, résultat relu et
   réconciliation en cas de timeout. Si le journal ne peut pas écrire, ne pas
   commencer la révocation et ne pas libérer la quarantaine.

**Écart à résoudre avant intégration** : aucune preuve d'une quarantaine complète
sur les accès directs n'est acquise. Une adaptation limitée d'un garde existant
ou des politiques d'accès peut être nécessaire. **Aucune modification RLS/grant
n'est autorisée actuellement : STOP avant ce delta et soumettre le diff exact.**
Un contrôle uniquement dans le proxy Next ne ferme pas la voie REST directe.

L'audit applicatif devra compléter les événements Auth natifs : demande,
environnement, compte, contexte, initiateur réel, vérification et approbateur
ou propriétaire infrastructure (sans le faire passer pour une autorité P6ONE),
motif, phases, timestamps, résultat, références opaques des facteurs et sessions.
Pas de secret TOTP, QR, OTP, cookie, jeton ou clé. L'append-only ne doit pas être
présenté comme inviolable pour un superutilisateur de l'hôte ; une assurance
contre ce dernier demanderait une ancre d'audit indépendante, non présumée ici.

## 5. Menaces et contrôles obligatoires

| Menace | Contrôle proposé / condition |
|---|---|
| Prise de compte avec seul mot de passe | Propriété plateforme vérifiée, forte réauthentification opérateur et vérification identité distincte ; pas de code rétroactif |
| Admin tenant / auto-approbation Founder | Pas de commande Admin générique ; circuit exceptionnel séparé ; autorité indépendante pour assisted normal |
| Changement de compte/projet/tenant | Binding immuable et relecture serveur de la cible ; aucune cible fournie librement au moment de révoquer |
| Rejeu ou double clic concurrent | Challenge aléatoire, empreinte stockée, consommation CAS atomique durable et lease unique ; aucune nouvelle tentative aveugle après timeout |
| Ancien accès AAL2 encore valable | Quarantaine incluant REST/RPC et contrôle de session ; pas de simple suppression de refresh token présentée comme révocation immédiate de tous les JWT |
| Accès AAL1 après suppression | Quarantaine durable jusqu'au nouveau TOTP vérifié ; jamais dérivée de `nextLevel` seul |
| Timeout entre Auth et audit | Intentions persistées, identifiant de demande stable, relecture fournisseur et reprise idempotente ; pas de transaction SQL fictive couvrant Auth |
| Fuite de secret ou énumération | Secrets seulement via UI officielle d'enrôlement, jamais logs/URL ; messages publics génériques ; consultation du seul dossier propre |

## 6. Délais décidés — séparation QA / production obligatoire

- Production / incident réel : délai cible **24 h**, à revalider avant production,
  après notification via un canal préexistant
  dont le contrôle est vérifié. Pas de nouveau canal déclaré pendant l'incident
  comme seule preuve. Si aucun canal vérifiable n'existe, arrêter la procédure.
- QA uniquement : délai **5 min**, clone exact `p6one_business_completion_20261012a`
  et transport Auth local existant. Ce délai n'est pas un paramètre navigateur
  ni une valeur de repli pour un environnement production.
- Réauthentification opérateur fraîche : **5 min maximum**.
- Challenge final : **10 min**, usage unique, compte/projet/demande fixés ; pas
  de token dans URL, logs, screenshot ou chat ; pas de JWT fabriqué.
- Fenêtre de réenrôlement après consommation : **15 min**. À expiration,
  conserver la quarantaine et refaire une vérification supervisée, sans accès
  métier ni nouvelle révocation automatique.
- Les tests unitaires utilisent une horloge injectée. La future recette réelle
  attendra le délai QA de5min ; aucune modification de l'horloge des services.

## 7. Séquence exacte proposée

1. Revue de cette architecture par le propriétaire ; aucune mutation Auth.
2. Implémentation contrôlée des prérequis manquants ; revue séparée des éventuels
   deltas de sécurité ou de persistance. Aucun nouveau rôle métier.
3. Recette complète sur fixture QA hors NOVA, après autorisation de sa création
   et de son enrôlement/révocation. Ni le Founder ni les données métier acquises
   ne servent de fixture de test destructif.
4. Présenter les preuves et demander **séparément l'autorisation de révocation
   du Founder**. L'accord de conception ou de recette fixture ne la vaut pas.
5. Relire côté serveur le compte Founder exact et l'absence d'autre autorité ;
   vérifier propriété infrastructure, forte réauthentification et identité.
6. Enregistrer motif/accord, notifier et attendre le délai de sécurité. Préparer
   le challenge borné ; ne pas supprimer de facteur à cette étape.
7. Activer et tester la quarantaine complète, y compris anciens tokens et REST
   direct. Vérifier audit disponible et mécanisme de reprise.
8. Consommer atomiquement le challenge et fixer une lease sur cette seule demande.
   Revalider l'accord, l'identité, la cible, les délais et l'état des facteurs.
9. Après journalisation d'intention, révoquer via l'API officielle le ou les
   facteurs perdus expressément approuvés, sans toucher aux autres facteurs.
   Relire le résultat Auth. Révoquer les sessions concernées avec le mécanisme
   officiel, puis prouver le refus des anciens accès ; ne pas promettre un
   rollback distribué des effets déjà réalisés.
10. L'utilisateur se réauthentifie normalement et effectue lui-même le nouvel
    enrôlement officiel. Secret nouveau, affiché seulement dans son navigateur.
    L'agent ne lit ni le QR ni le secret ni le code.
11. Vérifier le nouveau TOTP auprès du fournisseur et AAL2 ; confirmer facteurs,
    sessions, identité et permissions inchangées ; prouver le rejet de l'ancien
    facteur et l'usage unique. Enregistrer l'issue avant de lever la quarantaine.
12. Connexion normale, F5 et audit ; préparer/tester la récupération future puis
    fermer les seules preuves métier PENDING_MFA.

## 8. Rollback, reprise et impact Auth

**Avant révocation** : annuler/expirer la demande et le challenge ; aucune
mutation du facteur. Si la quarantaine est déjà activée, son retrait nécessite
une relecture prouvant qu'aucun effet Auth n'a commencé ; ne pas déverrouiller
sur un simple timeout ou état incertain.

**Après révocation** : l'ancien secret n'est pas restaurable par rollback SQL.
Ne pas réinjecter de secret/facteur ni restaurer une sauvegarde Auth. Conserver
la quarantaine, réconcilier avec le fournisseur et reprendre l'enrôlement après
vérification d'identité. Une panne d'audit ou expiration reste bloquante, sans
accès métier rétabli par défaut. Le remplacement est une compensation sécurisée,
pas une annulation de la suppression.

Le fournisseur et le ledger applicatif sont deux systèmes : pas d'atomicité
globale implicite. L'effet Auth doit être préparé, journalisé, relu puis repris
de manière idempotente. Les anciennes sessions/jetons exigent une preuve dédiée.

## 9. Mutations QA nécessaires — recette fixture autorisée, non exécutée

- Créer si nécessaire une identité **fixture QA** dédiée hors NOVA, sans rôle
  plateforme réel ; utiliser le harnais isolé pour simuler les conditions de
  sole-Founder sans modifier le registre des autorités QA.
- Enrôler deux facteurs de test, provoquer refus/expiration, exécuter le reset
  de cette fixture et le remplacement, puis vérifier audit et session.
- Déployer seulement après revue le stockage de demandes/audit et les protections
  nécessaires. La quarantaine pourra nécessiter une autorisation de changement
  de sécurité limitée : à obtenir avant tout DDL/RLS/grant.
- Aucune de ces étapes n'est couverte par l'ancienne autorisation WBS ou par
  l'autorisation de sauvegarde Livrable/Commerce/publication configuration.
- **Révocation Founder réel QA : accord distinct obligatoire après recette.**
- Production, NOVA, port3000 et paramètres existants des services hors périmètre.

## 9 bis. BLOCKER d'intégration constaté, avant toute révocation

Inspection du seul clone QA en `BEGIN READ ONLY ... ROLLBACK` :

- base attendue confirmée ; aucune entrée `pgrst.db_pre_request` dans les
  paramètres DB/rôle inspectés ; aucune fonction recovery/quarantine/pre_request
  dans les schémas applicatifs ;
- ACL globale par défaut des nouvelles fonctions créées par postgres :
  `{postgres=X/postgres}`. Dans public, l'ACL additionnelle existante concerne
  postgres/service_role, pas anon/authenticated ;
- le gateway existant relaie Auth/REST, sans garde de récupération. Aucun code
  ni paramètre du gateway/conteneur n'a été changé.

Cette inspection n'a pas lu de secret, d'état de facteur, de token ou de donnée
métier ; aucune simulation de claims/rôle ni écriture n'a été effectuée. Elle
ne constitue pas un contrôle des variables d'environnement du conteneur.

Le crochet PostgREST est exécuté sous le rôle de la requête. Un nouveau garde
ne pourra donc pas être appelé par authenticated sans droit EXECUTE. Le droit
anon est également nécessaire si le crochet doit préserver les accès anonymes
précédemment autorisés, plutôt que provoquer un refus global hors récupération.

**Changement minimal à soumettre avant application :**

1. Ledger privé MFA, non exposé à la Data API, sans droits directs aux rôles
   clients ; demande/challenge/audit/quarantaine séparés des masters métier.
2. Nouveau garde `public.p6one_mfa_recovery_guard()` sans argument ni mutation,
   search_path fixé ; lecture privée strictement liée au sujet de la requête
   authentifiée. Aucune capacité de reset ni de choix d'un autre compte.
3. **Deux nouveaux droits uniquement sur ce nouveau garde :**
   `GRANT EXECUTE ON FUNCTION public.p6one_mfa_recovery_guard() TO anon, authenticated;`
   Aucun grant existant, rôle, membership ou policy métier à modifier. Ne pas
   rétablir PUBLIC EXECUTE ni changer les ACL par défaut.
4. Configuration `pgrst.db_pre_request` du seul clone QA vers ce garde, puis
   rechargement de configuration PostgREST existant, sans recréer de conteneur.
5. Contrôle API/SSR cohérent et essais réels ancien JWT / REST direct / RPC,
   avant toute action Auth. Une erreur ou un ledger indisponible doit bloquer
   le sujet en récupération, pas lui rendre l'accès par défaut.

**Cette exception de grant n'est pas autorisée par la décision actuelle.**
Ne pas remplacer l'absence d'EXECUTE par un changement de rôle, un proxy frontend
ou une modification cachée d'une fonction d'autorisation métier existante.
Le diff SQL exact sera soumis et testé en ROLLBACK avant application autorisée.

L'adaptateur Auth admin local doit aussi être branché à une capacité serveur QA
existante et vérifiée : l'exécuteur actuel ne possède aucun credential et ne lit
aucune clé. L'Edge Function admin existante illustre le mécanisme serveur officiel,
mais son existence dans le dépôt ne prouve pas un runtime Auth admin QA disponible.
Aucune clé ne devra être demandée dans le chat, récupérée depuis les conteneurs,
fabriquée ou exposée au navigateur pour fermer cette preuve.

Référence : [PostgREST pre-request](https://docs.postgrest.org/en/v13/references/auth.html)
et [configuration](https://docs.postgrest.org/en/v13/references/configuration.html).

## 10. Tests exigés avant utilisation sur Founder

| Niveau | Cas | État |
|---|---|---|
| Unit local | Binding demande/compte/projet/tenant/environnement, preuve manquante/refusée/expirée, pas d'auto-approbation ni Admin implicite, AAL1/session absente | PASS : modèle de revue uniquement |
| Intégration QA | Claim à usage unique et concurrence, expiration serveur, refus non autorisé, canal de notification, audit append-only/indisponible | NOT_VERIFIED |
| Sécurité QA | Ancien JWT AAL2, REST direct, RPC, API, SSR, session expirée, tentative cross-tenant et compte différent | NOT_VERIFIED |
| Auth QA | Ancien TOTP rejeté après révocation ; nouveau accepté ; code invalide/expiré ; panne provider et reprise | NOT_VERIFIED |
| UI QA | Dossier/F5/session, erreurs françaises, enrôlement utilisateur, reprise après expiration, aucun secret dans logs/copies | NOT_VERIFIED |
| Non-régression | Rôles/grants/permissions/memberships inchangés, candidat métier inchangé hors impact MFA démontré | NOT_VERIFIED pour le futur flux intégré |

## 11. Éviter le single point of recovery après récupération

V1 doit permettre un second facteur réellement indépendant, choisi au login et
testé, avant retrait du facteur perdu lorsque possible. Ne pas copier la même
seed sur deux appareils en appelant cela deux facteurs indépendants.

Prévoir une seconde autorité plateforme indépendante **uniquement après décision
explicite de gouvernance/provisionnement**, jamais automatiquement à l'occasion
du recovery. Les recovery codes futurs, si retenus et supportés, doivent être
testés bout en bout avant d'être comptés comme protection. Tant que cette
redondance n'est pas effectivement configurée/testée, le verdict no-single-point
reste NOT_VERIFIED.

## 12. Verdicts actuels et références

BOOTSTRAP_SECURE_FOUNDER_RECOVERY = NOT_VERIFIED — revue/prérequis manquants.
MFA_RECOVERY_NORMAL_FLOW = NOT_VERIFIED.
MFA_RECOVERY_NO_SINGLE_POINT_FAILURE = NOT_VERIFIED.
MFA_RECOVERY_NO_PRIVILEGE_ESCALATION = NOT_VERIFIED E2E — refus unitaires PASS.
MFA_RECOVERY_AUDIT = NOT_VERIFIED.
MFA_RECOVERY_PRODUCTION_READY = NOT_VERIFIED — lancement bloqué.

Mise à jour après autorisation du garde : SQL installé et contrôlé en QA,
sans activation du hook ni révocation. Le détail effectif, les empreintes et les
deux limites restantes sont dans `P6ONE_MFA_ACCOUNT_RECOVERY_V1.md` : paramètre
PostgREST14.12 attaché au rôle technique (non exécuté sous interdiction ROLE) et
capacité Auth admin QA non disponible dans le runtime contrôlé. La création du
nouveau schéma initialement envisagé a été abandonnée au profit du schéma privé
Admin existant, sans nouveau droit CREATE/USAGE. Aucune nouvelle revue générale
requise, seulement ces points d'intégration précis. Founder toujours interdit.

Mise à jour suivante : exception ALTER ROLE ciblée autorisée/appliquée ; hook
effectivement exécuté par REST après NOTIFY (compteur0→1, sans restart). Le
blocage d'activation est fermé. Le credential admin QA doit être renseigné par
l'opérateur dans le seul runtime CLI dédié ; aucune recherche de secret. Voir
la dernière section du dossier MFA pour le contrat exact. Fixture E2E, anciens
tokens et cross-tenant restent à prouver réellement avant toute demande finale
Founder. Aucune révocation, aucune mutation Founder et aucune nouvelle revue
générale ouverte à cette étape.

Les 23 nouveaux tests unitaires ne sont pas des preuves de reset, de rejet TOTP,
d'audit immuable ou de récupération Founder réelle. Le candidat fonctionnel
reste PASS ; aucune des dix preuves PENDING_MFA n'est fermée par cette étude.

Références primaires consultées pour la proposition :

- [Supabase MFA admin deleteFactor](https://supabase.com/docs/reference/javascript/auth-admin-deletefactor) : opération privilégiée officielle et effet sur les sessions.
- [Supabase enroll](https://supabase.com/docs/reference/javascript/auth-mfa-enroll) : création puis vérification réelle du facteur.
- [Supabase sessions](https://supabase.com/docs/guides/auth/sessions) : portée des JWT et contrôle de session pour les refus stricts.
- [Supabase Auth audit](https://supabase.com/docs/guides/auth/audit-logs) : événements natifs, à compléter par l'audit de décision.
- [OWASP MFA Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html) : recovery ne doit pas devenir un contournement, vérification forte et notification lors des changements de facteur.
