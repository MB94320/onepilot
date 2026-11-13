# P6ONE SaaS V18 — Admin model

## 2026-10-02 — Delta motif activé, LOT3 reste PASS

Les quatre définitions autorisées du candidat LOT4 remplacent uniquement le minimum arbitraire par motif non vide/non blanc. Besoin enregistré en audit admin.set_membership_role via UI réelle, Manager conservé après F5. Pas de nouvelle architecture Admin, aucun autre cutover rejoué. Les tests de scopes/contrats impactés restent verts.

## Final pre-GO LOT4 — 2026-10-02

LOT3 PASS maintenu. UI V18 utilise Modules / Gérer les modules / Modules autorisés. Adaptateur P6Domains → primitive générique P6OverflowList, deux valeurs +N ; le clic ne sélectionne pas la ligne et n'ouvre pas une fiche utilisateur. Actions 0/1/2+ et toolbar Golden communes inchangées. Backend/domain keys/cutovers LOT3 inchangés ; suppression du minimum motif reste uniquement dans le candidat LOT4 final en attente de GO.

## Stabilisation UI — 2026-10-01

LOT3 reste PASS. Les cellules Actions utilisent P6ActionMenu : action seule directe, menu uniquement pour plusieurs exécutions disponibles, aucun menu vide. P6Domains rend deux domaines puis +N et drawer partagé. P6ReasonField + validAuditReason centralisent l'obligation/audit ; les handlers transmettent le motif. Les quatre opérateurs distants exigent encore 12 caractères jusqu'au GO du candidat LOT4 unique ; aucune nouvelle mutation Admin rejouée. Rattachement : options bornées aux comptes du tenant et aux rôles gérables, sans auto-matching ni changement backend. Correction partagée GoldenTable : ne plus absorber Escape/Tab des dialogs portaled ; isolation Enter/espace de la cellule maintenue.

## LOT3 — modèle produit final (2026-10-01)

- `resolveAdminContext()` tranche avant lecture : platform pour le Founder en Vue plateforme, tenant avec `activeTenantId` obligatoire pour Founder/Owner/Admin dans une organisation. Manager et Member sont refusés avant lecture.
- Les read-models sont bornés avant requête ; les projections sérialisées sont revalidées avant rendu. Les sections platform-only sont refusées en tenant scope.
- `p6_admin_command` expose les contrats audités réels : profil, rôle/suspension/réactivation, domaines, grant projet V18, invitation, rattachement ressource, privacy et plan. Chaque mutation requiert motif, garde d’autorité et seconde lecture.
- Users & Access utilise une seule entrée `P6ActionMenu` par ligne : Voir, identité, rôle, cycle membership, domaines, grant projet, privacy et révocation seulement lorsque les handlers existent. Aucun menu vide, aucune rangée de boutons concurrente.
- Security décrit la posture ; Sessions est en lecture seule ; Alerts contient les points d’attention ; Audit est immutable ; Analytics distingue mesures canoniques et facturation non connectée ; Help explicite scope, audience, actions et conséquences.
- Invitation : préparation `READY_TO_SEND`, annulation et seats audités. Envoi externe N/A tant que Resend/SMTP n’est pas connecté.
- État final : ASTERIA Business 360, NEXA Pro, ORION Solo ; deux ressources synthétiques ASTERIA non rattachées conservées ; aucune fixture temporaire active.

## LOT3 recette produit — état courant (2026-10-01)

Le noyau distant est acquis : quatre commandes actives. Recette réelle Founder : suspension/réactivation Member ASTERIA et Business 360 annuel→Pro annuel→Business 360 annuel ; état cible restauré et événements conservés. Changer le plan depuis AdminSubscriptionActions réutilise la commande auditée, confirme le dirty-state et exige verified avant refresh.

Read-models bornés : subscriptions avec nom/version du plan réel, catalogue avec prix/version/quote/recommended réels, audit avec autorité/motif allowlist et noms d'acteurs obtenus par un seul batch d'IDs issus de la page déjà scopée. Les comptes voisins ne deviennent pas une source de labels. Absence de nom = indisponibilité FR, pas UUID.

Le candidat unique remplace people/require_context/p6_admin_command et ajoute un helper product_command (8→9 fonctions). Il étend le contrat SQL à profil, modules, grant canonique READ projet, rattachement/détachement confirmé, préparation/annulation invitation et demande/annulation privacy. Aucun opérateur global Auth, MFA, email, paiement, session revoke ou audit edit. Le projet canonique est project_projects, pas la table legacy projects vide.

L'API parseAdminCommand n'accepte encore que les quatre commandes installées ; aucune nouvelle action n'est faussement exposée. Raccordement UI/API, seconde lecture de chaque nouveau type et preuves permissions/scopes/F5 restent à terminer après le gate. Les modifications de module_keys ne prouvent pas encore leur enforcement sur les routes/RLS. Aucun verdict complet Manage Membership/Grant ni invitation/privacy.

Gate courant : P6ONE_V18_LOT3_PRODUCT_FORWARD_GATE.md ; LOT4 interdit.

## LOT3 activation — état courant 2026-10-01

p6_admin_context/people/sessions/command et quatre implémentations privées sont activés en DEV, SHA gelé conservé. People/sessions positifs et six frontières réelles recettés, audit de lecture présent. Scope tenant strict même Founder, aucune commande métier positive sous ce GO. Projection Founder sans membership affiche En attente malgré Auth/MFA/autorité sains : futur delta SQL contrôlé, pas changement non revu du candidat.

Résultat exact : P6ONE_V18_LOT3_CUTOVER_RESULT.md. LOT4 non démarré. Les checkpoints suivants décrivent l'état antérieur.

## LOT3 — noyau local, activation distante non effectuée (2026-10-01)

Un seul `AdminWorkspace`, `AdminRoute`, read-model et handler de mutation ; le contexte, jamais une implémentation alternative, distingue platform et tenant.

| Acteur | Platform | Tenant propre | Tenant voisin | Catalogue global |
| --- | --- | --- | --- | --- |
| Platform Founder/Superadmin | Autorisé | Autorité platform_superadmin conservée, aucun membership ajouté | Contexte explicite autorisé | Founder seulement |
| Tenant Owner | Refus | Membership actif + permission + entitlement | Refus | Lecture des offres selon règles existantes, pas de modification globale |
| Tenant Admin | Refus | Même garde ; pas d’auto-élévation, pas de modification Owner/Admin pair | Refus | Refus de modification |
| Manager / Member / External | Refus | Pas d’administration générale, même avec grant | Refus | Refus |
| Solo Owner | Refus | Administration de son tenant uniquement | Refus | Refus |

`AdminContext`: scope, activeTenantId, tenantReference/name, actorId, actorPlatformRole, actorTenantMembership, permissions, entitlements, authoritySource. Auth vérifié avec `getUser`, autorité via registre/RPC canonique. Source absente = erreur explicite. Cache React limité à la requête serveur. Les non-admins sont rejetés avant les lectures d’entitlements réservées.

Routes : `/platform/admin`, `/platform/admin/[section]`, `/[orgId]/admin`, `/[orgId]/admin/[section]`. Une entrée sidebar contextuelle ; lien de compte et breadcrumb cohérents. Sections platform-only : organizations, plans, integrations. Scope fix2026-10-01 : racine tenant et alias français utilisent AdminRoute tenant, l'alias organisations est refusé même pour Founder. Anciens composants globaux non montés ; aucune seconde implémentation active. Les workflows complets restent à fermer, pas un cutover produit achevé.

Mutations : `/api/platform/admin/commands` et `/api/organizations/[orgId]/admin/commands` partagent le même handler. Vérification Origin/Host, JSON allowlist, limites, contexte serveur et RPC JWT-bound. Tenant cible forcé depuis la route pour les utilisateurs tenant ; Founder plateforme fournit une cible explicite validée côté DB. Pas de service_role navigateur.

## Candidat DB unique — périmètre borné

`candidates/P6ONE_V18_LOT3_ADMIN_CANDIDATE.sql` crée un schéma privé `p6one_admin` et huit fonctions : quatre privées require_context/people/read_sessions/command et quatre wrappers publics p6_admin_context/people/sessions/command. Rien sous supabase/migrations ; aucune application distante automatique.

- Garde : acteur existant non banni, session signée existante/non expirée, AAL2 si facteur vérifié, autorité plateforme ou membership actif Owner/Admin, entitlement canonique.
- People : Auth comme source de compte, projection sans secrets, une personne = une ligne avant pagination 50 ; memberships visibles limités au scope, MFA booléen et activité uniquement. Aucune autorité tirée de user_metadata.
- Sessions : projection id/user_id/dates/AAL/organisations ; pas de refresh token, IP, agent ou secret facteur. Lecture sensible auditée.
- Command : suspension/réactivation/rôle membership, changement plan ; anciens opérateurs réutilisés ; protection Founder, soi-même, dernier Owner, promotion interdite, version assignable et capacité seats. Mutation + audit canonique atomiques ; handler relit la DB avant succès puis UI refresh/F5 à prouver après GO.
- RLS : aucune policy ni ACL de table existante modifiée. Les helpers privés SECURITY DEFINER ont search_path fixé et vérifient le contexte avant tout accès Auth ; wrappers SECURITY INVOKER. EXECUTE PUBLIC/anon retiré, authenticated explicitement autorisé.
- Data impact installation : aucune création/édition de compte, membership, plan, entitlement, abonnement ou donnée métier. Les RPC actives produiront ensuite de l’audit lors des lectures sensibles et mutations autorisées. Aucune Edge redéployée.

Rollback : suppression des seuls huit objets/fonctions et du schéma privé, sans CASCADE. Ne prétend pas annuler les mutations métier réalisées après activation ; restauration de données exigerait une autorisation séparée et un backup privé courant.

Commande nouvelle : verrou organisation avant protections/écriture ; les chemins anciens ne sont pas automatiquement sérialisés par ce verrou. Notification de rechargement PostgREST incluse après commit. Aucun SQL automatiquement placé dans la chaîne de migrations.

## Fidélité du replay

Docker postgres17.6 ; clone privé `p6one_v18_lot3_20261001`, source locale restaurée avec propriétaires/ACL conservés via supabase_admin (pas de --no-owner/--no-acl). Candidat appliqué avec postgres, rôle du préflight DEV. MD5 des opérateurs existants égaux au DEV. Le dump local est antérieur aux accounts QA et à module.admin Pro/Solo v2 déjà présents en DEV : seules ces métadonnées d’entitlement sont reproduites dans les fixtures transactionnelles annulées. Ce n’est pas un nouveau replay LOT1 ni un clone exhaustif actuel du DEV. Les identités de test sont isolées, sans password, pas de second Founder.

## Limites avant clôture LOT3

Ce candidat débloque le noyau Admin, PAS une acceptation de toutes les pages. Restent à fermer : contrôle plane (personnes actives distinctes, alertes critiques réelles), détail organisations, modification Profile/Auth, séparation grants, identity states et preview/rattachement, invitations READY_TO_SEND réel sans email fictif, pricing versionné, révocation sessions, sécurité/alertes distinctes, privacy et analyses complètes, audit de refus, mutations UI→DB→audit→second read→F5. Les anciennes RPC gardent leurs contrôles historiques ; le durcissement global de tous les chemins legacy n’est pas certifié par les seuls nouveaux wrappers.

Le défaut de scope des alias/racines est clos : display scope strict, KPIs locaux, subscription courante, audit allowlist sans raw metadata arbitraire. Tous les reads SQL sont prédicatés avant exécution ; users/sessions gardent paramètres scoped du candidat inchangé et projection défensive. Preuves Founder/QA et310 tests documentées dans SCOPE_FIX. Les autres limites ci-dessus subsistent.

Ne pas annoncer LOT3 PASS ni démarrer LOT4 avant ces preuves. Arrêt obligatoire avant mutation distante ; GO requis pour le seul candidat décrit, pas pour un déploiement ou une mutation métier non précisée.

Preuves finales : 297 tests, typecheck/ESLint/build verts ; replay et rollbackPG17.6 final verts ; six rôles navigateur réels verts sur scope/routes/API négative. Messages de refus serveur, sans chargement du read-model, remplacent le redirect tenant imbriqué qui causait l'erreur client observée. L'ancienne racine tenant et les alias restent à migrer fonctionnellement après fermeture des workflows, sans seconde implémentation nouvelle.
