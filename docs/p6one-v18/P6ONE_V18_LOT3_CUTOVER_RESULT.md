# LOT3 — résultat du cutover additif autorisé — 2026-10-01

LOT3_ADMIN_CUTOVER = PASS. P6ONE_SAAS_V18_LOT3 produit complet = FAIL / INCOMPLETE. Aucun LOT4.

GO explicite reçu dans le chat principal. Supabase DEV eqoddpmvxxfykumnvill, PostgreSQL17.6, acteur SQL postgres. Candidat exact installé une seule fois avec supabase db query --linked --file, transaction BEGIN/COMMIT et reload PostgREST. Aucun db push, migration history ajoutée, seed, invitation, compte créé, mutation MFA, Edge, déploiement, commit/push ou p6one-web.

- Candidat SHA256 : 6B9EE6D14E87BF3A593A9BDFDD981738FEFDCB0520BD5DCCAB498C1A18C7B395.
- Rollback SHA256 : 6B676DE89CC8F05C8134ACF46F3CE67FD426183A8401D8235D9C9A9B3A212ED5 ; prêt, non exécuté car installation saine. Supprime les huit fonctions privées/publiques et p6one_admin sans CASCADE, ne supprime ni audits ni mutations post-activation.
- Backup privé courant : C:/ONEPILOT_PRIVATE/P6ONE_V18_LOT3/pre-cutover/20261001T101713Z. Manifest SHA687147601101926C584FC421081664E4F8F1A898D979613BECCDD635F0808C3B. Huit dumps hashés PASS ; restore transactionnel dans nouvelle base locale p6one_v18_lot3_cutover_restore_20261001 PG17.6 PASS, 139 COPY table counts vérifiés, Founder/Auth/Profile1, tenants3, memberships10, subscriptions3, Storage metadata1. Aucun effacement de base existante. Storage binaires/configuration Edge/secrets externes non sauvegardés par le dump logique.
- Préflight : huit fonctions/schema absents ; cinq opérateurs existants MD5 + ACL identiques au clone PG17.6 validé ; module.admin activé sur les versions2 Business/Enterprise/Pro/Solo, aucune mutation entitlement.
- Après installation, huit signatures owner postgres, quatre privés SECURITY DEFINER/garde d'abord et quatre publics SECURITY INVOKER, search_path fixes ; anon EXECUTE=false, authenticated=true. Empreintes Auth/users, Profile, MFA, Superadmin, Storage, memberships, subscriptions, entitlements, table RLS-ACL et pg_policy identiques juste avant/après installation. Les logins QA ultérieurs modifient normalement activité Auth/sessions, ce n'est pas une mutation métier.
- RPC PostgREST réelles, sessions QA signées via login existant : context/people/sessions A/B/C positifs (5/4/1 personnes, sessions non vides), six frontières croisées DENY, commandes étrangères DENY, plateforme DENY pour QA, Manager/Member ROLE_DENIED, anon refusé. Aucun résultat ne contient UUID/nom voisin ni champ secret. Zéro commande métier positive.
- Chrome automatisé : neuf routes/source-projections chacun pour AdminA/AdminB/SoloC, matrix3/3 ; six rôles matrix6/6, API403/TENANT_DENIED, routes étrangères refusées, zéro erreur client. Chrome interactif Founder session existante : plateforme3tenants, people11 dont Founder, sessions avec AAL2 Founder ; puis people ASTERIA5/NEXA4/ORION1, aucun voisin dans tableau tenant, retour Vue plateforme. Pas de nouvelle saisie MFA ni lecture de cookie/JWT/OTP.
- Audit DB : admin.people.read/admin.sessions.read présents après activation, acteur renseigné, résultat success et tenant approprié (NULL réservé plateforme). Ces writes d'audit et sessions Auth ordinaires font partie de la recette lecture autorisée. Aucune écriture métier positive.

## Preuves et limites

Workspace chat : lot3-cutover-proof/current-backup-restore.json, installation.json, activated-rpc-matrix.json, read-audit.json, advisor-summary.json, tenant-browser/scope-matrix.json, roles/role-matrix.json et captures founder-platform.png, founder-people-platform.png, founder-sessions-platform.png, founder-asteria-people.png, founder-nexa-people.png, founder-orion-people.png.

Les deux skills Supabase/PostgreSQL ont imposé validation des signatures/droits et backup restorable avant installation ; browser a confirmé les reads sur vraies sessions, pas des fixtures affichées. Aucun changement de candidat n'a été introduit.

Advisors : zéro finding ciblant p6_admin_* ou p6one_admin ; alertes legacy conservées : 4 security-definer views ERROR, 9 RLS-disabled tables ERROR, 10 mutable-search-path WARN, 29 anon-definer-executable WARN, 59 authenticated-definer-executable WARN, 3 RLS-enabled/no-policy INFO et protection mots de passe compromis non activée WARN. Leur présence antérieure est compatible avec empreintes RLS/ACL inchangées et candidat ne créant aucune table/view ; ce n'est PAS une certification sécurité plateforme globale. Pas de durcissement hors GO.

Observation produit réelle : la ligne Founder sans membership est présentée « En attente » par le nouveau read-model people alors que son compte/MFA/autorité sont sains. Cela ne change pas l'autorisation ; correction de projection à préparer dans un delta SQL contrôlé, pas modification non revue du SHA déjà appliqué. Dates/UUID sessions bruts et workflows Admin non exhaustifs restent limites produit, pas LOT3 PASS.

Les mutations positives UI→DB→audit→second read→F5, invitations/identity/attachment, plans/pricing, revoke sessions, alertes, privacy/analytics, responsive/accessibilité complets et audit des refus restent à fermer. Toute mutation positive exige acteurs/cibles/actions/restauration détaillés et autorisation spécifique. Ne jamais réappliquer ce candidat pour compléter la recette.

```text
LOT3_ADMIN_CUTOVER = PASS
BACKUP_CURRENT = PASS
BACKUP_RESTORE_PG17_6 = PASS
EXACT_CANDIDATE = PASS
INSTALLED_FUNCTIONS = 8
RPC_ACL = PASS
FOUNDER_SESSION_MFA_PRESERVED = PASS
FOUNDER_PLATFORM = PASS
FOUNDER_TENANT_SCOPE = PASS
TENANT_SCOPE_BROWSER = PASS
RPC_TENANT_BOUNDARIES = PASS
ROLE_BOUNDARIES = PASS
READ_AUDIT = PASS
ROLLBACK_READY = PASS
ROLLBACK_EXECUTED = NO
POSITIVE_BUSINESS_MUTATIONS = NONE
REMOTE_MUTATION = EXACT_LOT3_CANDIDATE_APPLIED + EXPECTED_READ_AUDITS
P6ONE_SAAS_V18_LOT3 = FAIL — PRODUCT_INCOMPLETE
NEXT_LOT = NOT_STARTED — LOT4
```
