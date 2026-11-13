# LOT5 — activation exacte et recette de fondation

Date locale 2026-10-03 ; installation UTC 2026-10-02T22:21:54Z. P6ONE_SAAS_V18_LOT5 = PASS. LOT0–4 PASS conservés ; LOT6 non démarré.

GO : `GO P6ONE SAAS V18 LOT5 SUBSCRIPTION FOUNDATION`.
DEV : eqoddpmvxxfykumnvill. Application unique `db query --linked --file` transactionnelle ; aucun db push, migration tierce, Edge ou déploiement.
Candidat : candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql.
SHA : B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2.
Rollback : candidates/P6ONE_V18_LOT5_ROLLBACK.sql ; SHA 586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7. Ne pas rejouer le candidat déjà installé.

## Preuves et état cible

Backup privé courant : C:/ONEPILOT_PRIVATE/P6ONE_V18_LOT5/pre-foundation/20261002T221646Z ; 5 dumps/manifest SHA, aucun secret ou dump raw dans le repo. Restore17.6 nouveau clone p6one_v18_lot5_current_restore_20261003,141tables vérifiées. Schémas Auth/Storage/public/Admin/Profile/history inclus ; binaires Storage/config externe exclus, non modifiés.
Replay exact clone p6one_v18_lot5_go_replay_20261003 : PASS264cellules, mutations locales transactionnelles ROLLBACK, reapply LOT5_ALREADY_PRESENT attendu, rollback exact empreinte1afa3e44ca8e3e3669d492cb8c161711. Erreur initiale du vérificateur de comptages (>100 arguments jsonb_build_array) corrigée sans recommencer la restauration ni changer SQL.
Installation : 8 tables privées RLS,14 fonctions privées,3 wrappers INVOKER ; anon EXECUTE=false, authenticated EXECUTE moteurs gardés=true et DML direct=false ; 12 policies RESTRICTIVE Qualité,9triggers. Empreintes pré/post Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL/policies historiques égales. Aucune version historique réécrite.
ASTERIA Business360v2 annuel399/utilisés5/réservés0 ; NEXA Prov2 annuel249/4/0 ; ORION Solov2 annuel149/1/0. A/B quantité commerciale inconnue (Contrat non renseigné), Solo1. Zéro nouveau contrat/garantie/éligibilité/override/changement. Pas d'affectation silencieuse des versions3/4.

## Recette LIVE distincte des mutations locales

Chrome automatisé Aadmin/Badmin/Cowner3/3 : vraie connexion QA privée, offre actuelle d'abord, comparer volontairement, catalogue LIVE (plus PREPARED), 4cartes/prix mensuels-annuels/12mois/Education/IA prévue, +N/drawer/Escape/search/exportCSV/copy/fullscreen, F5 conserve la souscription. Viewports390x844,768x1024,1440x900,1920x1080 clair/sombre sans overflow racine. Capture tableau sombre fullscreen inspectée ; six routes étrangères refusées.
Chrome Founder session réelle existante : catalogue LIVE et plateforme3tenants, A/B/C données main tenant-only, F5 ASTERIA ; pas nouveau challenge ni modification MFA. Audits réels authority_source=platform_superadmin, target_tenant/context concordants.
RPC via clé publique + véritables sessions QA : huit profils, Owner/Admin bornés tenant/self ; Manager/Member/anon refusés. Six directions A/B/C refusent lecture/commande/UUID connu/UPDATE direct. Legacy refresh_project_audit_score testé avec vrais UUID voisins et anon :42501 avant mutation. IA refuse tout appel fonctionnel. Secondread identique. Audits de lecture présents.
**Aucune mutation métier positive distante pendant cette recette** : upgrades/downgrades/cycle/cancel/reactivate, licences/réservations/garanties/immutabilité sont prouvés au replay local exact PG17.6. Cette clôture accepte la FONDATION installée, pas un paiement, un moteur IA livré ou un nouveau contrat commercial réel. Aucun faux succès externe.
170/170 tests impactés PASS ; tsc --noEmit PASS ; ESLint ciblé PASS ; npm run build PASS ; git diff --check PASS. Aucune modification produit supplémentaire pendant ce GO ; seuls scripts de preuve/docs évoluent. p6one-web, Stripe, Resend, Vercel, production et LOT6 non touchés.

## Advisors — classification sans masquage

LOT5 : huit INFO rls_enabled_no_policy sont intentionnels sur schéma privé, deny-by-default et aucun DML direct ; seul moteur gardé accède aux données. Pas de nouveau SECURITY DEFINER public ni mutable search_path LOT5 ; wrapper invoker et vues existantes ACL préservées. RPC score historique anon-executable conserve son ACL, mais guard FORBIDDEN/plan+IAM prouvé LIVE pour UUID existants ; l'alerte ne signifie pas une mutation autorisée.
Performance LOT5 :12 INFO unindexed_foreign_keys, optimisations à traiter avant volumétrie sous gate SQL ciblé, pas nouveau SQL hors SHA. Références exactes : discount_versions.plan_id ; education_eligibilities.verified_by ; enterprise_contract_overrides.created_by/entitlement_key/subscription_id ; feature_catalog.entitlement_key ; license_contracts.created_by ; price_guarantees.created_by/pricing_version ; subscription_changes.created_by/result_subscription_id/target_plan_version_id. Les lectures tenant principales et PK/uniques sont déjà indexées ; tables métier nouvelles vides sauf catalogue33/pricing8/remise1.
Hors LOT5 :4 vues legacy SECURITY DEFINER (hr_employee_audit_history, project_staffing_project_overview, project_staffing_employee_overview, project_staffing_skill_match_overview) ;10 search_path legacy ;9tables public legacy sans RLS (audit_logs, commandes, fournisseurs, offres, prospects, offres_gonogo, offres_fiche_technique, commande_lignes, commande_revues) ;29anon/59authenticated RPC SECDEF à revue périmètre métier ; protection mots de passe compromis Auth non activée. Backlog sécurité existant conservé, pas certification sécurité globale LOT12. Autres performance initplan19/unusedindex69/policiespermissives4 hérités.
Liens : [RLS sans policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [vues definer](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view), [search_path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable), [index FK](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys).

## Continuité

Preuves non sensibles dans lot5-stage/evidence/post-go : current-backup.json/current-backup-restore.json/pg17-result.json/pg17.log, pre-install.json/post-install.json/install-receipt.json/installation-live.json, live-rpc-matrix.json/founder-browser.json/final-invariants-pricing.json, commercial-browser/results.json et captures, security-advisors.json/performance-advisors.json/final-validation.json.
NEXT_EXACT_ACTION : attendre instruction LOT6 ; ne pas l'ouvrir automatiquement. Rollback prêt mais seulement si guard de réconciliation satisfait ; audits conservés. Pas d'opération distante supplémentaire autorisée par cette clôture.
