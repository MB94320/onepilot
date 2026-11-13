# P6ONE SaaS V18 — Security Matrix — LOT6B continuation

## Frontières locales actuelles — 2026-10-04

| Capacité | Contrôle |
|---|---|
| Process read/adapt/save/version | Module Documents et domaine autorisé ; capacités calculées côté serveur ; tenant avant sérialisation ; pagination bornée |
| Process publish/retire | Admin ADMIN + Documents APPROVE + domaine autorisé ; standard immutable, family lock, revision optimiste, audit avant/après |
| Process businessLink | Registry fini tenant-local ; aucune URL externe/inconnue ni autre tenant ; module visible seulement si autorisé |
| SELF / CROSS | SELF par producteur réel ; CROSS indépendant si politique l’exige ; aucun acteur choisi par le client |
| Décision client | Projects APPROVE et target guard ; livré/SENT, preuve/date/décideur/motif ; trigger INSERT/UPDATE/DELETE ; préremplissage, déplacement et effacement refusés |
| Clôture | LAUNCH courant + chaque livrable transmis et explicitement accepté/daté ; zéro livrable ne donne pas GO |
| Concurrence client | Retry même requête retourne le même résultat/audit unique ; seconde décision opposée attend le lock puis IMMUTABLE_CLIENT_DECISION |

Preuves : PG17.6 bg/rollback/reapply, client-decision-concurrency.json SHA DB6DBE…20A3 ; Process concurrence C920 acquise, logique Process inchangée. Chrome Owner/Member nouveau flow en cours ; ne pas supposer un refus Manager si Projects APPROVE lui est attribué canoniquement. Aucun droit changé pour la recette.

REMOTE_MUTATION=NONE LOT6B. Les anciennes sections ci-dessous sont historiques.

## Chiffrage candidat local — dernier contrôle

Commerce WRITE pour création, APPROVE pour publication. Quote tenant résolu/vérifié avant lecture ; UUID version/vendor voisin DENY ; zéro résumé chiffrage étranger. Table private RLS/revoked clientCRUD et fonctions calculate/freeze non exécutables client ; entrée RPC invoker vers guard definer/search_pathpg_catalog. Motif/audit/version/policy et actor auth.uid(), aucune autorité provenant du fichier. Calculs/policy du client ignorés, champs calculés dans lignes refusés.

PG17.6 z replay/refus reapply/rollback empreinte ad8be171512f8adcf91d990dc37a45e4+3séquences PASS. Concurrence12versions/8retries/audit12/refus publication périmée PASS. Pas de moteur GO économique final livré : snapshot/fraîcheur doivent encore devenir des guards serveur avant gate. Aucun SQL distantLOT6B ; protections LOT0–5 inchangées.

## LOT6B — sécurité du dernier delta local

- Aucune mutation distante LOT6B. Lectures gardées QA, Founder réel, RLS/ACL/MFA et scopes acquis conservés ; aucune élévation navigateur pour le catalogue.
- Catalogue/preview reste Founder en Vue plateforme ; process definitions partagées exposent uniquement des définitions non sensibles, pas des dossiers/tenants voisins. Aucun nouveau ID client imposé au serveur.
- Calcul économique : refuse autre tenant/devis/devise lors des comparaisons. Contrat local n’est pas un enforcement RLS de lignes non encore persistées.
- Reader CSV/XLSX :2MiB fichier, limites ZIP300entrées/4MiBentrée/12MiBtotal,1000lignes/100colonnes, rejette extension/contenu non conforme et cellules calculées non autorisées ; valeurs calculées non considérées vérité importée. Pas de macro/external link exécuté, pas de POST/auto-matching. Références et autorité fichier restent à revoir par backend ; pas de prétention à un import arbitraire serveur sécurisé livré.
- Upload CUA refusé sans accès extension aux fichiers : permission non modifiée. Pas de contournement MFA ou stockage Founder. La recette fallback autorisée porte sur synoptiques Commerce/Projet uniquement.
- PG17.6 x : replay, refus reapply, rollback relationnel/schema/functions/ACL/RLS et trois séquences locale réconciliées PASS, empreinte a03af63c1109e1404360cbfbcf0e9d85. Concurrence acquise sur verrouillage inchangé conservée ; à rejouer sur candidat final si règles/locks changent.

## LOT6B — nouvelles preuves locales et delta navigateur

- A/B/C read/write six directions DENY conservées au replay candidat modifié ; anonyme sans EXECUTE. UUID connu organisation/contact/document étranger refusé même pour Founder en contexte tenant cible. Trigger contacts interdit FK voisine et changement de tenant.
- Gate effectif = dernière revue démarrée ; ancien GO ne contourne pas une nouvelle revue pending/NO_GO. UI/read-model et commandes réutilisent la même décision DB. Dérogation refusée si template interdit, motif/audit obligatoires.
- Accord client : APPROVE + revue d’offre GO actuelle + preuve référencée + éligibilité ; direct update exige aussi preuve, DB timestamp/audit. Modification et suppression d’un document accepté/revu refusées.
- UI écritures ne devient pas source d’autorité : contexte route/Auth/entitlements avant RPC et guard SQL final ; formulaires masqués si service absent. Chrome delta A/B/C accès tenant et ORION Commerce refusé, aucune erreur JS.
- Replay PG17.6/rollback/reapply LOCAL PASS ; mutations UI/DB/audit/F5 distantes pas déclarées. Concurrence acquise20+8 n’est pas extrapolée aux nouveaux workflows documentaires.

## LOT6B — sécurité locale et shell, 2026-10-03

| Contrôle | Preuve actuelle | Limite |
|---|---|---|
| Navigation modules | Chrome A Admin/B Admin/C Owner/A Member ; décisions READ serveur | Aucune permission issue du label de plan |
| Administration | canAdmin serveur + rôle/membership actif ; Member sans lien | Gardes Admin existantes conservées |
| Golden | Founder plateforme réel ; non-Founder route404 + lien absent ; lien absent Founder tenant | Pas de nouveau bypass NODE_ENV |
| ORION Commerce | page Accès refusé sans workspace ; GET et POST403 ENTITLEMENT_DENIED | Aucun RPC Commerce appelé pour ce refus |
| API tenant | tenant résolu route + Auth, pas tenant_id client ; même origine Host/Origin, cross-site refusé | RPC finale non activée |
| DB candidat local | six directions A/B/C read/write DENY ; idempotence/conversion/segregation/ACL anonymous | JWT de recette uniquement clone local, jamais preuve MFA distante |
| Numérotation locale | 20 créations concurrentes =20 IDs/20 chronos ; 8 retries =1 ID | Clone isolé canonique, données synthétiques locales |

REMOTE_MUTATION = NONE LOT6B. Founder/Auth/MFA/Storage/LOT0–5 inchangés ; aucun nouveau rôle, grant distant ou déploiement Edge. Le gate final reste non prêt.

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.


## LOT5 — décisions finales ACTUELLES — 2026-10-02

Ce bloc remplace les décisions commerciales LOT5 antérieures. Garantie **12 mois**, Education **7,99 € TTC de travail**, licences contractuelles distinctes des limites techniques. Anciennes valeurs 24 mois / 8,99 € et SHA C42CCE4F… / 79D709… OBSOLÈTES : ne pas appliquer.

Candidat final unique : `candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql`.
SHA-256 : `B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2`.
Rollback : `candidates/P6ONE_V18_LOT5_ROLLBACK.sql`, SHA `586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7`.
LOT0–4 PASS conservés ; LOT5 IN_PROGRESS pré-GO. Aucun SQL LOT5 distant, aucun LOT6.

Platform Founder ≠ affichage global dans tenant : read_model résout contexte avant query ; subscriptions/guarantees/eligibilities/changes/licenses bornées avant sérialisation. SELF Owner/Admin uniquement auth.uid ; Manager/Member/anon et six lectures/écritures cross-tenant refusés. Catalogue public ≠ contrats étrangers. RLS deny8tables privées, aucun DML direct authenticated ; trois wrappers INVOKER gardés, privileged functions search_path fixe. 12 nouvelles policies RESTRICTIVE qualité advanced sur audits/nonconformités/réponses ; RPC historique refresh_project_audit_score garde tenant/IAM/feature aussi. Contrainte différée subscription refuse contrat licence omis ; triggers réservations/memberships contrôlent capacité. ACL historique et owner de recalcul conservés. Aucun service_role navigateur, aucune Edge, aucun facteur MFA ou autorité Founder altéré.

## Historique conservé — les anciennes décisions LOT5 ci-dessous ne font plus foi

## Consolidation commerciale finale — 2026-10-02 (fait foi)

Aucune mutation SQL distante. Sept tables privées RLS deny-by-default, aucun accès direct anon/authenticated ; deux wrappers INVOKER et deux moteurs privés gardés par require_context/auth.uid/session/MFA. Founder global uniquement scope platform ; Founder tenant affiche seulement le tenant actif. Projections abonnements/garanties/éligibilités/changements bornées au serveur et recontrôlées avant sérialisation. DRAFT pricing refuse toute souscription current, y compris via commande Admin legacy. Garanties immuables, pas de réécriture de montant/version/tenant/cycle. IA disabled pour tous les plans ; trigger refuse toute activation jusqu’au gate de livraison LOT11. Missing RPC PGRST202 seul permet le catalogue explicitement PRÉPARÉ ; aucune substitution sur source live refusée/en erreur. Overrides Enterprise = préparation contractuelle, non activés par cette fondation.

Candidat unique révisé : C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995. Ancien SHA 79D709... obsolète, NE PAS appliquer. Gate : P6ONE_V18_LOT5_GATE.md. Aucun SQL LOT5 distant ; LOT6 non démarré.

## Historique pré-consolidation conservé

## Contrats commerciaux

Founder plateforme : read global ; Founder tenant : projection du tenant seulement, sans autre id/nom/plan/seat/souscription/éligibilité. Owner/Admin actif : tenant autorisé seulement. Solo SELF : auth.uid() et son appartenance active, jamais un user_id client ni un bypass Founder. Manager/Member/anon : control plane refusé.

Writes commerciaux internes : Founder uniquement, garde MFA/session/autorité existante, tenant et abonnement exacts, payload whitelist, motif non blanc, locks puis audit immutable. Six cross-tenant read/write et UUID étranger refusés en PG17.6.

Quatre tables privées : RLS deny by default, SELECT/DML direct refusés. Wrappers publics INVOKER ; moteurs definer privés au search_path fixé ; trigger guards lisent les références protégées indépendamment de la visibilité appelant, sans retourner leurs données. PUBLIC/anon EXECUTE révoqués. Aucune ACL/RLS existante élargie, aucune Edge redéployée.

L'expiration Education ne touche ni membership, ni entitlements, ni Auth. Aucun justificatif stocké. Réapplication du candidat refusée. Scope et sécurité LOT1/LOT3/LOT4 conservés ; schema LOT5 absent en DEV avant GO.

## LOT4 post-GO 2026-10-02

Installation exacte validée : cinq fonctions Profile ; anon execute=false, authenticated minimal, RPC publics invoker/private definer. Auth/Profile/MFA/registry/members/subscriptions/Storage/RLS/policies/ACL existants identiques avant/après installation. Aucun service_role navigateur/Edge changé. Tests directs RPC A/B/C : substitution user_id, injection autorité, blancs, timezone invalide et anon refusés. Sessions propres disponibles sous sessions Auth réelles ; Founder existant AAL2 conservé sans nouvelle MFA. Audits SELF authority_source=self. Valeurs QA restaurées, audits gardés.

## Préférences SELF ajoutées au candidat — 2026-10-02

Whitelist stricte kind/language/theme/dateFormat/timezone, aucun user_id ou autorité accepté. Même guard uid/session réelle/ban/MFA/membership ou registry Founder, même RPC et audit immutable ; autres metadata existantes préservées. Aucune préférence de langue/thème ne participe à l'autorisation. SELECT post-save Auth propre confirme quatre valeurs ; IANA vérifié client/serveur et pg_timezone_names SQL. Baselines distantes des quatre fonctions Admin recontrôlées read-only inchangées ; fonctions LOT4 non installées. Aucun nouveau grant table/RLS/Edge. Avatar route existante ownPath/authenticated inchangée.

## LOT4 SELF — 2026-10-01

Lecture serveur Profile : auth.getUser(), prédicats user_id propres avant requêtes, organizations uniquement depuis memberships propres, grants/privacy propres ; Founder n'obtient pas tous les tenants dans son profil. GET refuse substitution query, POST refuse clés personnelles inconnues/user_id, préférences allowlist. Chrome trois comptes : tentative autre identité read403/write400 PASS sans mutation.

Candidat unique non activé : SELF save/session basé auth.uid + JWT session_id/AAL, compte réel non supprimé/banni, registry Founder ou membership actif ; pas de service_role client. Payload quatre champs descriptifs uniquement, audit sans valeurs personnelles. Anon et inter-tenant refusés local PG17.6 ; rollback des empreintes contrôlées exact. RLS existante inchangée, ACL nouvelles minimales. GO requis avant toute DDL distante ; aucun ancien cutover rejoué.

## LOT3 — fermeture sécurité finale (2026-10-01)

| Frontière | Résultat |
|---|---|
| Founder plateforme | PASS : trois tenants autorisés, autorité registre, MFA conservé |
| Founder tenant | PASS : tenant actif uniquement dans le read-model Admin |
| Tenant Owner / Admin | PASS : tenant propre uniquement, aucune commande plateforme |
| Manager / Member | PASS : menu Admin absent, route refusée `ROLE_DENIED` |
| Solo ORION | PASS : scope ORION uniquement, plateforme refusée |
| A/B/C cross-tenant | PASS : routes étrangères refusées, API 403 `TENANT_DENIED`, aucun ID/nom/plan/seat voisin sérialisé |
| Mutations | PASS : contexte serveur source de vérité, allowlist payload, motif, audit et seconde lecture |
| RPC / ACL | PASS : wrapper authenticated, anon/PUBLIC refusés, helper privé `SECURITY DEFINER` à `search_path` durci |
| Audit | PASS : 13 familles de mutations présentes, acteur Founder, `platform_superadmin`, tenant cible, résultat success |

Le bug legacy `LEGACY_RH_DELETE_AUDIT_FK_DEFECT` reste backlog RH : la FK de l’audit bloque une suppression physique après disparition de la ressource. Aucune suppression physique n’est exposée par Admin LOT3 ; aucune donnée n’a été perdue.

## LOT3 recette produit — sécurité courante (2026-10-01)

Quatre mutations positives DEV synthétiques seulement ; Founder Auth/Profile/MFA/registre non altérés, aucun nouveau DDL/RLS/Edge/Storage. Six frontières A→B/C, B→A/C, C→A/B et rôles après restauration PASS. Nouveau SQL produit encore non installé.

Le forward candidate vérifie les empreintes exactes des trois définitions préexistantes avant installation et refuse collision/réapplication. Wrapper public INVOKER ; helper privé DEFiner, search_path fixe, PUBLIC/anon révoqués ; garde session/AAL/registre/tenant avant DML, verrou organisation, protections self/Founder/Owner, payload allowlist, scope projet borné, invitation sans Auth création, demande privacy sans effacement. Aucun service_role client.

Replay PG17.6 : statut/isolation sous authenticated ; opérateurs sous observateur SQL postgres avec acteurs/session/AAL JWT restaurés et gardes identiques, vérification DB/audit privilégiée. Cela certifie un candidat local, pas une recette browser distante. Rollback exact sur empreintes contrôlées + helper absent + séquences restaurées. Les nouveaux opérateurs doivent encore être testés sous de vraies sessions après GO.

Advisors exacts et classification A/B : P6ONE_V18_LOT3_LEGACY_ADVISORS.md. Vues RH/Projects definer, neuf tables legacy sans RLS, fonctions legacy et protection leaked-password restent du backlog explicite ; leur classement B n'est ni masquage ni PASS global sécurité. Domains module_keys : enforcement effectif pas encore certifié (route/RLS à contrôler avant verdict Manage Membership PASS).

## LOT3 activation — état courant 2026-10-01

Candidat gelé installé après GO : huit fonctions, paths fixes, privileges anon refusés/authenticated bornés. Auth/Profile/MFA/Superadmin/Storage/memberships/subscriptions/entitlements/RLS-ACL/policies inchangés à l'installation. Vraies sessions : six frontières RPC A/B/C, commandes étrangères, Manager/Member/anon refusés, zéro champ secret/metadata voisin ; Founder MFA sain sans bypass, read audits vérifiés. Advisors aucun finding LOT3 ; 4 views definer et9tables legacy RLS-disabled ERROR restent ouverts, plus WARN legacy. Pas de certification globale ni durcissement hors GO.

Résultat exact : P6ONE_V18_LOT3_CUTOVER_RESULT.md. LOT4 non démarré. Les checkpoints suivants décrivent l'état antérieur.

## ADMIN CONTEXT SCOPE LEAK — clôture delta 2026-10-01

Cause : racine et aliases tenant chargeaient des composants legacy qui appelaient get_platform_admin_control_plane selon autorité Founder. Fermés par raccordement à AdminRoute tenant vérifié côté serveur ; aucun global loader legacy monté. Toutes les tables tenant/scoped counts ont eq organisation/id avant await, RPC explicites p_scope/p_tenant ; sections globales refusées avant query ; réponses incohérentes abort, pas de post-filtrage client.

Tests injectent un port DB volontairement sans RLS (Founder peut tout lire) et trois tenants, puis vérifient chaque prédicat et zéro métadonnée étrangère sur treize read-modèles. Chrome lit aussi les vrais props Admin sérialisés ; Founder quatre contextes et comptes Admin A/B/Solo C PASS. Le répertoire de navigation Founder du TenantSwitcher, déjà autorisé, est séparé des payloads/metrics Admin. Aucune identité/session secrète ni stockage cookies exporté.

SQL/RLS/ACL/Edge inchangés ; replay PG17.6 et rollback existants conservés. Ce PASS de scope ne certifie pas tous les anciens RPC/Edge ni les nouveaux workflows avant activation.

## LOT3 — scope Admin / candidat non appliqué (2026-10-01)

Platform route = Founder registre uniquement. Tenant = Founder conservant autorité plateforme OU membership actif Owner/Admin + entitlement/permission ; pas de grant remplaçant la frontière de rôle. Le serveur résout le tenant ; corps manipulé refusé. Le handler vérifie Origin/Host et passe uniquement des paramètres validés aux RPC JWT-bound. Pas de service_role navigateur ni email hardcodé.

PG17.6 local : A↔B↔C DENY ; Manager/Member/anonymous/refus de session invalide ; MFA AAL1 refusé si facteur vérifié ; suspension Auth refusée ; modification Founder/soi-même/dernier Owner/promotion interdite ; UUID d’un autre tenant refusé ; plan downgrade au-delà seats_used+reserved refusé ; audit ctx autorité/contexte/cible et seconde lecture PASS. Aucune modification de facteur MFA réel.

Les helpers privés SECURITY DEFINER utilisent search_path fixé et guard en premier ; wrappers invoker ; EXECUTE PUBLIC/anon révoqué. Aucune RLS existante changée. Projections Auth sans mot de passe/token/secret facteur/IP ; audit de lecture sensible. Installation additive ne mutera aucune donnée métier.

LIMITES : ces preuves ne certifient pas le durcissement de tous les chemins RPC/Edge hérités ni l’audit des tentatives refusées ; aucune preuve browser mutation/F5 distante avant GO. Les nouveaux contrats sont proposés au gate, pas appliqués. Voir ADMIN_MODEL pour périmètre et rollback.

Matrice navigateur finale 6/6 : Owner A, Admin A/B, Manager/Member A et Solo C ; switcher tenant propre, Admin visible seulement Owner/Admin, accès voisin/platform refusé ; API cross-tenant403/TENANT_DENIED. Manager/Member affichent une surface serveur d'explication HTTP200 sans données protégées, code ROLE_DENIED ; aucune erreur client. Founder Chrome conserve autorité platform dans ASTERIA. Aucune élévation simulée ni extraction de session Founder.

Dernier candidat : organisation verrouillée avant opérations membership/plan ; rollback local sous rôle postgres préserve les empreintes contrôlées Auth/sessions/entitlements/audit/fonctions et ACL/RLS. Pas de preuve de sécurité exhaustive des anciennes routes/RPC/Edge ; aucune déclaration Security globale PASS.


| Surface | Contrôle | Résultat |
|---|---|---|
| Tenant boundary | RLS + `is_organization_member` avant métier | PASS |
| Founder | registre serveur, aucun email/UUID codé en dur | PASS |
| Client | aucun `service_role`; publishable/anon + JWT utilisateur | PASS |
| Edge | JWT vérifié, RPC sous session utilisateur | PASS |
| Nouvelles tables | RLS activée sur 15/15 tables publiques | PASS |
| Security-definer | `search_path` durci; PUBLIC/anon révoqués sur authz | PASS |
| Audit | UPDATE/DELETE bloqués par trigger | PASS |
| A → B / C | DENY | PASS |
| B → A / C | DENY | PASS |
| C → A / B | DENY | PASS |
| UUID connu | 6/6 invisibles | PASS |
| RPC cross-tenant | 6/6 `TENANT_DENIED` | PASS |
| Edge cross-tenant | 6/6 HTTP 403 `TENANT_DENIED` | PASS |
| Route/API directe | 6/6 zéro ligne | PASS |
| Writes cross-tenant | insert 403; update/delete zéro ligne; cible intacte | PASS |
| Member | projet assigné ALLOW; admin et voisin DENY | PASS |
| Tenant Admin | own tenant/admin ALLOW; voisin DENY | PASS |
| Unauthenticated Edge | DENY | PASS |

## Matrice A/B/C

| Session | A | B | C |
|---|---:|---:|---:|
| A | ALLOW | DENY | DENY |
| B | DENY | ALLOW | DENY |
| C | DENY | DENY | ALLOW |

Preuves réelles: 5 sessions Auth, 12 domaines, RPC, REST, Edge, UUID connu, writes négatifs et dashboards Founder A/B/C.

## LOT6A — garde des nouvelles surfaces

| Surface | Source d’autorité | Limite |
|---|---|---|
| Catalogue Golden | Auth getUser + is_platform_superadmin serveur | Non-Founder notFound, lien seulement Founder plateforme |
| Sidebar tenant | getUiContext(reference) + 7 décisions p6one_authorize READ | reference inconnue/étrangère rejetée ; erreur source fail-closed |
| Simulation sidebar | modules simulés INTERSECTION modules serveur | aucune extension de droits |
| KPI pur | facts/calendar tenant identique | TENANT_DENIED sur mélange ; aucune lecture DB dans helper |
| Glossaire/contrats | metadata locale non tenant | pas de données business globales |
| Futures sources métier | tenant + entitlement + IAM + scope/grant | revalider RLS/ACL legacy avant branchement |

Aucune policy/ACL/Edge/Auth/MFA/Storage modifiée. Source salaire/coût privé ne doit pas suivre droit annuaire seul. Global search futur filtre avant count/snippet. Support/AI absents d’exécution. Le catalogue Founder technique affiche explicitement les noms de sources, pas une surface utilisateur ordinaire.

Recette finale : A/B/C 3/3 PASS ; six routes et références de contexte étrangères DENY sans metadata étrangère ; Golden non-Founder 404 ; absence de lien Golden ; ORION ne retrouve pas Finance par recherche de navigation. Prix souscrits et contexte restent identiques après F5. Preuve `evidence/lot6a/browser/results.json`. Aucune mutation métier positive ni changement SQL/RLS.
