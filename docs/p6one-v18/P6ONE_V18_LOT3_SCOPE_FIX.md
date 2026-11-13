# LOT3 — Admin scope fix — 2026-10-01

Cause confirmée : /[orgId]/admin et plusieurs aliases montaient les composants hérités globaux ; ceux-ci confondaient Founder authority avec display scope et appelaient Control Plane global. Racine/aliases désormais AdminRoute scope=tenant, serveur vérifié avant read-model. Global seulement /platform/admin. Pas une dissimulation CSS/client.

readAdminSection vérifie les droits puis readAdminModel utilise le scope explicite. En tenant : ID obligatoire ; organisations.eq(id), autres sources/counts.eq(organization_id) avant await ; RPC p_scope=tenant/p_tenant actif ; current subscription only. Projection défense en profondeur : tenant ID/name/nested memberships étrangers font échouer avant sérialisation. Audit sans raw metadata historique arbitraire. Aucun predicate basé sur « Founder donc tout ». Le TenantSwitcher Founder demeure navigation autorisée indépendante, pas une source de KPI/plan/seats.

Dashboard plateforme : 3 tenants, Business360/Pro/Solo, seats50/10/1. Dashboards Founder A/B/C : 1 ligne, seats utilisés5/4/1 respectivement ; KPI locaux, pas de tenant count. Alertes sans source = Non disponible, jamais zéro inventé.

## Preuves

- Tests40 LOT3 et310 total : treize nouveaux tests port DB sans RLS, Founder platform/A/B/C, Admin A/B/Solo, treize read-models par contexte, tous predicates vérifiés, RPC étrangers/nested memberships refusés, scopes invalides et global aliases refusés ; clé de contexte purgant drawers/sélections et guard cohérence context/model. SQL candidat inchangé.
- Chrome Founder existant, sans nouvelle connexion/MFA : platform puis racines A/B/C, captures et vrais props Admin HTML/RSC. localhost3000 route initialement signalée observée corrigée. `lot3-browser-proof/scope-fix/founder-model-matrix.json` PASS.
- Logins QA privés existants Admin ASTERIA/NEXA et Solo ORION : neuf routes par compte (root, seats, subscriptions, abonnements, parametrage, audit, identities, utilisateurs, securite), pas de UUID/nom voisin dans model sérialisé ni tableau ; alias organisations refusé. `scope-matrix.json` 3/3 PASS, zéro erreur client. Aucun fichier cookies/session exporté ; aucune mutation métier.
- People/sessions nouveaux RPC absents avant GO : Source non disponible explicite, aucune identité de substitution. Leur contrat SQL scoped PG17.6 reste acquis, pas de fausse recette positive distante.
- TypeScript, ESLint ciblé, build final après clé de contexte exit0 ; git diff --check exit0. Primitives Golden inchangées, LOT2/core/historiques verts.
- Rôle matrix6/6 recontrôlé après scope fix : Owner/Admin/Manager/Member/Solo, routes étrangères et plateforme refusées, API403 TENANT_DENIED ; aucune erreur client, zéro mutation métier.

Preuves dans le workspace du chat : lot3-browser-proof/scope-fix. Captures founder-platform.png, founder-asteria.png, founder-nexa.png, founder-orion.png, asteria-original-route-3000.png, founder-asteria-drawer-final.png et trois tenant-root.png QA.

```text
LOT3_SCOPE_FIX = PASS
PLATFORM_ADMIN_SCOPE = PASS
TENANT_ADMIN_SCOPE = PASS
FOUNDER_PLATFORM_3_TENANTS = PASS
FOUNDER_ASTERIA_ONLY = PASS
FOUNDER_NEXA_ONLY = PASS
FOUNDER_ORION_ONLY = PASS
TENANT_ADMIN_ASTERIA_ONLY = PASS
TENANT_ADMIN_NEXA_ONLY = PASS
NO_METADATA_CROSS_TENANT = PASS
ADMIN_CONTEXT_ENGINE = PASS
DIRECT_ROUTE_GUARDS = PASS
READ_MODEL_SCOPE = PASS
TESTS = PASS
TYPECHECK = PASS
ESLINT_TARGETED = PASS
BUILD = PASS
GIT_DIFF_CHECK = PASS
REMOTE_MUTATION = NONE
CUTOVER_CANDIDATE_CHANGED = NO
CUTOVER_SHA = 6B9EE6D14E87BF3A593A9BDFDD981738FEFDCB0520BD5DCCAB498C1A18C7B395
```

Rollback SHA6B676DE89CC8F05C8134ACF46F3CE67FD426183A8401D8235D9C9A9B3A212ED5 inchangé. PG17.6 replay/rollback précédents conservés, aucun rejeu requis car zéro delta SQL/RPC/RLS. La fidélité du clone privé et les limites post-activation sont toujours celles du gate.

GO P6ONE SAAS V18 LOT3 ADMIN CUTOVER : proposé de nouveau uniquement pour le candidat final borné décrit dans le gate. Pas appliqué ; confirmation explicite requise. LOT3 global reste incomplet ; LOT4 non démarré.
