# P6ONE SaaS V18 — LOT3 Admin : gate du noyau additif

2026-10-01. GO final reçu et candidat exact APPLIED au DEV. LOT3_ADMIN_CUTOVER=PASS pour le noyau additif huit fonctions, pas LOT3 produit complet. Ne pas réappliquer. Backup frais/restoration PG17.6 139 tables/counts, contrôles RPC/ACL/audit et preuves navigateur : P6ONE_V18_LOT3_CUTOVER_RESULT.md. Les sections avant activation ci-dessous sont historiques ; le GO de ce chat remplace la suspension précédente.

## Gate renouvelé après ADMIN CONTEXT SCOPE LEAK

L'ancien GO reste suspendu ; ne rien appliquer sans nouvelle confirmation explicite. Scope fix PASS : racine et aliases tenant raccordés au moteur serveur, predicates avant lectures, dashboard local et projections sans métadonnées voisines ; Founder platform/A/B/C et trois logins Admin/Solo prouvés.310 tests, typecheck/lint/build verts ; rôle matrix6/6 recontrôlé, sélection/drawer purgés au changement de contexte. Détails dans P6ONE_V18_LOT3_SCOPE_FIX.md. Correction UI/routes/server-read-model uniquement : candidat SQL et rollback inchangés, SHA ci-dessous toujours finals ; preuves PG17.6 acquises conservées sans rejeu. Le gate reste borné au noyau huit fonctions, pas à l'acceptation Admin complète.

## Autorisation précise proposée

`GO P6ONE SAAS V18 LOT3 ADMIN CUTOVER`

Cette confirmation autoriserait uniquement l'installation transactionnelle du candidat ci-dessous dans Supabase DEV `eqoddpmvxxfykumnvill`, après préflight sans dérive et backup privé courant vérifié. Elle ne couvre aucun déploiement, Edge, invitation/email, création de compte, modification de facteur MFA, paiement, production ou mutation métier de recette non spécifiquement validée. Les mutations positives sur des comptes synthétiques devront être détaillées et autorisées avant leur exécution ; les refus API testés jusqu'ici n'ont rien modifié.

## Fichiers et SHA-256 gelés

| Fichier dans docs/p6one-v18/candidates | SHA-256 |
| --- | --- |
| P6ONE_V18_LOT3_ADMIN_CANDIDATE.sql | 6B9EE6D14E87BF3A593A9BDFDD981738FEFDCB0520BD5DCCAB498C1A18C7B395 |
| P6ONE_V18_LOT3_ADMIN_ROLLBACK.sql | 6B676DE89CC8F05C8134ACF46F3CE67FD426183A8401D8235D9C9A9B3A212ED5 |

Rien ajouté sous supabase/migrations ; ne pas lancer db push. Un seul candidat SQL LOT3 ; aucun LOT0/1/2 rejoué. HEAD inchangé `cea7fc9e2d0028075e30b641daaf6283f7190745`, aucun commit/push.

## Objets et impact

Schéma privé nouveau `p6one_admin`, absent au préflight DEV. Huit fonctions nouvelles, toutes absentes au préflight :

| Privé SECURITY DEFINER, garde en premier | Public SECURITY INVOKER |
| --- | --- |
| p6one_admin.require_context(text,uuid) | public.p6_admin_context(text,uuid) |
| p6one_admin.people(text,uuid,integer) | public.p6_admin_people(text,uuid,integer) |
| p6one_admin.read_sessions(text,uuid,integer) | public.p6_admin_sessions(text,uuid,integer) |
| p6one_admin.command(text,uuid,text,uuid,text,jsonb) | public.p6_admin_command(text,uuid,text,uuid,text,jsonb) |

search_path fixé ; PUBLIC/anon interdits, authenticated explicitement autorisé aux signatures nécessaires. Auth UID/session/AAL vérifiés ; Founder via platform_superadmins sans membership artificiel ; Owner/Admin tenant actif + authorization/entitlement. Aucun service_role client.

RLS : zéro modification de policy existante. Tables/ACL existantes : zéro modification. Pas de table nouvelle. Edge : NONE. Plan/prix/entitlement/seed/Auth/MFA/membership/subscription à l'installation : zéro DML. Pro/Solo v2 disposent déjà de module.admin en DEV, aucun delta entitlement nécessaire. NOTIFY pgrst reload schema livré après COMMIT.

Après installation, lectures people/sessions sensibles et commandes autorisées créeront des événements dans canonical_audit_events. Commandes disponibles : suspend/reactivate/set_role sur membership et change_plan via opérateurs existants. Elles protègent la cible, Founder, soi-même, dernier Owner, promotion et seats ; motif/cible tenant imposés, même transaction audit, seconde lecture serveur avant succès. Aucun autre workflow n'est implicitement autorisé.

## Preuves locales finales

- Docker Desktop sain ; clone `p6one_v18_lot3_20261001` PostgreSQL17.6 ; base source privée `postgres` non modifiée.
- Install/rollback exécutés sous `postgres`, rôle observé en DEV. Restore local a conservé propriétaires/ACL. Opérateurs legacy current_organization_role, operate_admin_user_access, operate_tenant_subscription identiques par MD5 au DEV.
- SQL sous vrais rôles PostgreSQL authenticated : six frontières A/B/C, UUID connu, écritures croisées, Manager/Member, Anonymous, auto-élévation/soi-même/Founder/dernier Owner, sessions manquantes/révoquées, AAL1 si MFA vérifié, compte banni, projections sans secrets, people distincts avant pagination, changement plan/seats/audit/seconde lecture PASS. Fixtures transactionnelles annulées, aucune création distante ni deuxième Founder.
- Rollback objets + empreintes contrôlées fonctions/RLS-ACL/Auth/sessions/entitlements/audit identiques avant/après ; valeurs des séquences consommées par tests restaurées uniquement dans le clone isolé. `lot3-local-proof/pg17-replay-rollback.json` et `.log` du workspace de chat.
- 310/310 tests : LOT3 40, LOT2 26, LOT1 7, Golden6, historiques/sécurité231. TypeScript, ESLint ciblé et build exit0 ; diff-check final documenté dans STATUS.
- Chrome manuel Founder plateforme/ASTERIA, tri asc/desc/reset, filtres organisation/numérique, zéro résultats/reset/Escape et focus. Captures seats light/dark et `founder-tenant-seats-dark-final.png`.
- Chrome automatisé avec credentials QA privés existants, login réel, six rôles : Owner A, Admin A/B, Manager/Member A, Solo C. Scope/switcher/sidebar/routes et API négatives PASS, zéro erreur client. `lot3-browser-proof/role-matrix-final/role-matrix.json` est le résultat courant ; anciennes captures failure sont historiques.

Limite de fidélité : baseline privée locale antérieure aux comptes QA et module.admin Pro/Solo v2 DEV. Les fixtures reproduisent seulement ces entitlements DEV déjà vérifiés, dans la transaction annulée. Ce n'est PAS un clone exhaustif DEV frais. Les empreintes ne représentent pas un hash intégral de toutes les données métier. Une exigence de clone complet récent impose un nouveau dump privé/replay avant activation, pas une affirmation artificielle de PASS.

## Rollback et procédure après éventuel GO

1. Revalider projet, SHA, absence de collisions/objets, schéma des opérateurs et leurs ACL ; vérifier backup privé courant/restorable. Dérive → STOP, nouveau candidat/preuve/GO.
2. Appliquer exclusivement le candidat transactionnel. Vérifier signatures/ACL et PostgREST, session Founder saine et trois tenants ; aucun bypass MFA.
3. Recetter lectures/projections. Pour des mutations métier positives de recette, présenter d'abord acteurs/cibles/actions et restauration prévue ; confirmation spécifique requise.
4. En échec d'installation transactionnelle : aucune activation partielle. Après activation, rollback supprime seulement les huit fonctions et le schéma sans CASCADE, puis reload RPC. Il n'annule PAS les événements d'audit ou mutations métier ultérieurs. Data restore = procédure/autorisation séparées.
5. Compléter les workflows LOT3 restants et recetter UI→DB→audit→seconde lecture→F5. Les racines/alias utilisent désormais le moteur partagé scoped. Ne pas ouvrir LOT4.

## Verdict demandé — état réel avant activation

PASS ci-dessous signifie preuve du contrat borné (garde/surface testée), pas disponibilité de tous les workflows Admin. FAIL signifie incomplet ou non prouvé ; aucune fuite observée dans la matrice testée.

```text
P6ONE_SAAS_V18_LOT3 = FAIL
ADMIN_CONTEXT_ENGINE = PASS
PLATFORM_ADMIN_ENTRY = PASS
TENANT_ADMIN_ENTRY = PASS
CONTEXT_AWARE_SIDEBAR = PASS
FOUNDER_PLATFORM = PASS
FOUNDER_TENANT_CONTEXT = PASS
TENANT_OWNER = PASS
TENANT_ADMIN = PASS
MANAGER_BOUNDARY = PASS
MEMBER_BOUNDARY = PASS
SOLO_BOUNDARY = PASS
PLATFORM_ROUTES = PASS
TENANT_ROUTES = PASS
DIRECT_ROUTE_GUARDS = PASS
GOLDEN_COLUMN_SORT = PASS
GOLDEN_COLUMN_FILTER = PASS
GENERIC_FILTER_BLOCK_REMOVED = PASS
CONTROL_PLANE = FAIL
TENANTS = FAIL
USERS_ACCESS = FAIL
IDENTITIES_RESOURCES = FAIL
ATTACHMENT = FAIL
INVITATIONS = FAIL
PLANS_PRICING = FAIL
SUBSCRIPTIONS = FAIL
SEATS = FAIL
SECURITY = FAIL
SESSIONS = FAIL
ALERTS = FAIL
AUDIT = FAIL
PRIVACY = FAIL
ANALYTICS = FAIL
HELP = FAIL
ZERO_DEAD_CONTROLS = FAIL
MUTATIONS_DB_AUDIT_F5 = FAIL
LIGHT_DARK = FAIL
RESPONSIVE = FAIL
ACCESSIBILITY = FAIL
PROJECT_NON_REGRESSION = PASS
RH_NON_REGRESSION = PASS
LOT1_SECURITY_NON_REGRESSION = PASS
LOT2_GOLDEN_NON_REGRESSION = PASS
TYPECHECK = PASS
ESLINT_TARGETED = PASS
BUILD = PASS
GIT_DIFF_CHECK = PASS
REMOTE_MUTATION = PENDING_GO
NEXT_LOT = NOT_STARTED — LOT4 interdit avant LOT3 PASS
```

Précisions : racine tenant et aliases français corrigés, moteur partagé uniquement, global sections refusées dans un tenant. Golden filtres/export portent sur le lot50 chargé, pas une requête exhaustive globale. Project/RH : suites impactées vertes et comportement de tri legacy conservé par opt-in, preuves visuelles LOT2 acquises sans changement de styles métier. Responsive/accessibilité/theme de toutes les nouvelles pages LOT3 non exhaustivement prouvés. SECURITY global/Edge legacy, audit des refus, alertes réelles, identity/attachment/invites lifecycle, pricing versionné, privacy/analytics et révocation sessions restent ouverts.
