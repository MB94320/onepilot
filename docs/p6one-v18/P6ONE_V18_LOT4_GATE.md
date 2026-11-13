# LOT4 — gate FINAL 2026-10-02 : Profile SELF / préférences / motifs Admin

STATUT : GO reçu et candidat exact appliqué le 2026-10-02T07:16:46Z. Recette distante terminée PASS ; voir STATUS. Le contenu pré-GO ci-dessous est historique. NE PAS réappliquer.

GO attendu : **GO P6ONE SAAS V18 LOT4 PROFILE FOUNDATION**.

Candidat à appliquer seul : candidates/P6ONE_V18_LOT4_PROFILE_CANDIDATE.sql.

SHA-256 : `4F959EEC7265D722F2DD481A21152E073A23286BD82F024512FD75104BFCE585`.

Rollback : candidates/P6ONE_V18_LOT4_ROLLBACK.sql, SHA-256 `BA7016E9F4DAE104EA1C228FF235A4C8BE8641FB0550DA641B6D888864E43DAB`.

Ancien candidat SHA 953D... remplacé : ne pas utiliser cet ancien SHA. LOT4 reste IN_PROGRESS jusqu’à application autorisée et recette distante ; les PASS de ce gate sont pré-GO uniquement.

## Périmètre exact

- Quatre fonctions existantes, définition de base contrôlée par MD5 : public.operate_tenant_subscription, public.operate_admin_user_access, p6one_admin.command, p6one_admin.product_command. Seul le minimum arbitraire du motif devient non vide/non blanc ; permissions, limites, tenant checks et audit conservés.
- Nouveau schéma privé p6one_profile : save(jsonb), sessions(). RPC publics : p6_save_self_profile(jsonb), p6_profile_capabilities(), p6_self_sessions(). Le même save(jsonb) accepte la branche strictement bornée profile_preferences : language fr/en/es, theme light/dark/system, date_format et timezone dans pg_timezone_names ; metadata existantes préservées, audit profile.preferences_updated, aucune table nouvelle. Identité exclusivement auth.uid(), session réelle propre, MFA/AAL2 conservé si requis, compte non banni/supprimé, registry Founder ou membership actif ; aucune substitution user_id acceptée.
- À l'installation, aucune donnée métier modifiée. À l'usage SELF uniquement : auth.users.raw_user_meta_data descriptif et public.profiles.full_name ; trace immutable public.canonical_audit_events sans valeurs personnelles dans metadata. Préférences persistant dans Auth descriptif, jamais source d’autorité. Sessions propres lues uniquement, sans tokens/IP exposés.
- Aucun changement de table/policy RLS, aucun service_role navigateur, aucun Edge/deploy. ACL nouvelles : anon/public refusés, authenticated usage/exécution minimale. Fonctions publiques invoker, fonctions privées definer avec search_path fixé.
- SQL unique transactionnel ; jamais db push global. Les fragments CORE/REASON sont des sources locales, pas des candidats séparés à appliquer.

## Preuves locales

PostgreSQL 17.6 : replay exact PASS ; SELF save canonique/Auth cohérents, audit présent, autre utilisateur inchangé, payload cross-user refusé, sessions propres seulement, motif court audité, blancs et inter-tenant refusés, anon refusé. Fixtures transactionnelles annulées. Rollback : égalité des empreintes contrôlées (définitions/ACL fonctions, données Auth/Profile/members/audit, ACL/RLS tables publiques) ; ce n'est pas une restauration physique globale de toutes les séquences.

327 tests PASS ; TypeScript/ESLint/build PASS. Recette navigateur SELF trois tenants et domaines/actions/light-dark responsive réalisée sans mutation métier. Save/F5 distant et sessions distantes restent à prouver après GO ; aucun PASS fictif. Avatar : workflow existant réutilisé, upload/suppression non rejoués avant GO.

Ne pas réappliquer les cutovers LOT3. Avant application : vérifier l'absence de dérive des quatre baselines et disposer d'un backup DEV courant. Après GO : appliquer ce seul SHA puis recetter et restaurer les champs synthétiques modifiés en conservant les audits.
