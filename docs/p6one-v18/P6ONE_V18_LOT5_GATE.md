# P6ONE SaaS V18 — LOT5 FINAL GO GATE

## Gate consommé — 2026-10-03 — NE PAS RÉAPPLIQUER

GO explicite reçu et candidat B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 installé uniquement une fois à eqoddpmvxxfykumnvill UTC2026-10-02T22:21:54Z. Backup/restore courant141tables/PG17.6/replay264cellules/rollback exact PASS ; invariants pré/post PASS ; recette LIVE et170tests/build PASS. P6ONE_SAAS_V18_LOT5=PASS fondation. Voir P6ONE_V18_LOT5_ACTIVATION.md et STATUS actuel. STOP, LOT6 non démarré. Le gate ci-dessous est la trace historique avant application, pas une nouvelle demande de GO.

LOT0–4 PASS acquis. **LOT5 IN_PROGRESS — préparation locale finale PASS, activation distante non autorisée.**
Ancien candidat C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995 OBSOLÈTE, NE PAS APPLIQUER ; même règle 79D709…/05BB…/BBF688… intermédiaires.

## Fichiers exacts

- DEV : eqoddpmvxxfykumnvill.
- SQL unique : candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql.
- SHA FINAL : **B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2**.
- Rollback contrôlé : candidates/P6ONE_V18_LOT5_ROLLBACK.sql.
- SHA rollback : **586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7**.
- Snapshot préparé : src/lib/subscription/prepared-catalogue.json généré exactement de ce candidat ; aucun metadata tenant privé.

## Périmètre SQL précis

Huit tables nouvelles dans schéma privé p6one_commercial : éligibilités, remises versionnées, changements d'abonnement, overrides Enterprise préparés, politiques prix/version, garanties12mois, catalogue features, contrats licences.
14 fonctions privées : licenses, guard_licenses, feature_entitled, feature_authorized, freeze_version, freeze_entitlements, freeze_discount, guard_guarantee, freeze_pricing, guard_subscription_pricing, validate_subscription_licenses, catalogue, read_model, command.
Trois RPC nouvelles INVOKER : p6_subscription_foundation(text,uuid), p6_subscription_command(text,uuid,text,uuid,jsonb,text), p6_feature_authorized(uuid,text,text).
Une RPC existante modifiée : refresh_project_audit_score(uuid), même signature/owner/ACL et logique métier ; seul guard ajouté plan Qualité avancée + IAM afin de fermer le bypass SECURITY DEFINER. Définition exacte précédente incluse au rollback.

Huit versions publiques nouvelles : v3 lancement ACTIVE, v4 standard futur DRAFT pour Solo/Pro/Business/Enterprise ; huit clés registry fines, canonical_plan_entitlements nouvelles uniquement.
Vue canonical_tenant_seats : mêmes colonnes/ACL/security_invoker ; dates lifecycle prises en compte, plafond technique legacy conservé.
9 triggers : protection versions, entitlements, prix, garantie et remises ; licence reservation/membership et subscription. Contrainte deferred empêche affectation nouvelle offre payante sans contrat, même via ancienne RPC.

## RLS / ACL / données

RLS deny par défaut sur 8 tables privées ; aucun DML/SELECT direct Auth/anon. Public/anon révoqués, authenticated uniquement moteurs gardés nécessaires et wrappers ; acteur résolu Auth/registry/session/MFA existants.
**12 policies RESTRICTIVE nouvelles** sur project_audits / project_nonconformities / project_audit_responses. Réduction Qualité avancée nouvelles versions Pro, maintien grandfathering v1/2. Autres policies historiques non changées.
Read model borné platform/tenant/self, aucune donnée contractuelle voisine. Founder tenant reste affichage tenant ; Tenant Admin ne modifie pas catalogue.
À l'installation : aucun abonnement existant réaffecté, aucun contrat payant inventé, aucune garantie ni éligibilité réelle attribuée. Auth/Profile/MFA/Storage/memberships/invitations/seeds QA existants intacts.
Edge impact = NONE. Stripe/Resend/Vercel/p6one-web/LOT6/agents IA = NONE.

## Décisions incluses

Lancement mensuel : Solo9,90TTC individuel, Pro19,90HT par licence, Business34,90HT par licence ; annuel99/199/349.
Standard futur12,90TTC /24,90HT /39,90HT ; annuel129/249/399. Enterprise devis.
Garantie individuelle12mois, snapshot prix/cycle/source/version et dates ; aucune hausse automatique à expiration.
Education SOLO+EDUCATION+EDUCATION_PRICE 799centimes TTC DRAFT configurable, pas Student, pas justificatif durable. Pas de remise active.
Quantité licences payantes distincte de technique ; Solo1, A/B quantité historique inconnue. Réserve/used/release/available déterministes, contrôle capacité serveur.
Pro capacité&charge + qualité essentielle ; Business équipes/staffing/qualité/finance avancés. Matrice33features/14catégories issue CPAs.
Solo carte sans IA, comparatif — ; IA Pro essentielle/Business avancée/Enterprise options, toutes PLANNED et execution disabled.
Politique IA 5% CA HT réel cible/8% plafond, quota mensuel, pacing>30% en7jours, Luna prioritaire et Sol complexe autorisé ; contrat réserve atomique AVANT provider testé. Adaptateurs/ledger/provider durables sont LOT11, pas actifs dans LOT5.
Pricing/current subscription et coûts : source réelle, pas facture/MRR/ARR/churn/consommation fictive.

## Preuves

PG17.6 p6one_v18_lot5_economics_20261002g : replay PASS, 264cellules PASS, licences10/8/1/1 vs technique50, limite/cancel et paid plan sans contrat DENY, Qualité Pro directREAD/INSERT/UPDATE/DELETE/recalcul RPC DENY ; Business autorisé. Six cross-tenant READ/WRITE, UUID, metadata, Founder/global/tenant, SELF, Manager/Member/anon, immutabilité/audit PASS.
Réapplication refusée LOT5_ALREADY_PRESENT (message ERROR attendu du test, pas échec replay).
Rollback exact : empreinte a711a246f329de2baa6870fb0c9d5bc5 = a711a246f329de2baa6870fb0c9d5bc5 incluant functions/ACL/policies/Auth/Profile/members/plans/subscriptions/entitlements/audit/view et registry.
170/170 impactés PASS ; TypeScript/ESLint ciblé/build/diff PASS.
Chrome QA3/3 PASS : offre actuelle première/cycle historique, F5, comparer4cartes/prix lancement/futur/TTC/HT/12mois/Education/+N, search/exportCSV/copy/fullscreen, six routes cross-tenantDENY ; quatre tailles390/768/1440/1920 lightdark. Founder réel Chrome catalogue+ORION PASS sans MFA rejoué.
Preuve browser source PREPARED, pas recette SQL LIVE avant GO. Contrat AI testé avec provider local factice de test seulement, aucun appel externe.
DEV readonly actuel : Postgres17.6, schéma p6one_commercial absent, 0versionsf650 ; A/B/C v2 annuels399/249/149, utilisés5/4/1 et réservés0, inchangés.

## Après autorisation uniquement

1. Vérifier GO explicite et SHA source/destination.
2. Backup DEV privé **courant** + restore PG17.6 ; capturer empreintes/ACL et définition exacte refresh_project_audit_score DEV pour confirmer baseline rollback.
3. Appliquer SEUL ce fichier transactionnel, pas supabase db push global. Lock timeout5s ; drift ou reapply refusé = STOP.
4. Post-read invariant Auth/Profile/MFA/registry/members/subs/Storage ; fonction/RLS/ACL/features/prix corrects.
5. Recette LIVE RPC/DB/audit/secondread/F5 et QA réversible explicitement autorisée, A/B/C états cible conservés.
6. Rollback : refuse si nouveaux contrats/garanties/changes/eligibilities/overrides ou remise activée nécessitent réconciliation ; aucun audit métier effacé. Restore baseline seulement si conditions du rollback exact réunies.
7. Pas LOT6 dans ce run.

## Autorisation à fournir

**GO P6ONE SAAS V18 LOT5 SUBSCRIPTION FOUNDATION**

STOP. Aucun SQL distant appliqué avant ce GO dédié au SHA final ci-dessus.
