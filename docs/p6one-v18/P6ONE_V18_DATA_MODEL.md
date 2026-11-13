# P6ONE SaaS V18 — Data Model — LOT6B continuation

## Modèle local actuel — 2026-10-04

- Réutilisation de project_deliverables pour décision client : accepted_date, acceptance_decision, acceptance_comment, approver_name, rejection_reason. Aucun deuxième registre de réception. Transmission = actual_delivery_date + état interne + preuve audit ; accord client constaté séparément et immutable. CLOSURE exige transmission et acceptation explicites.
- process_versions privé : tenant/family/source_key/domain/version/revision/contentJSON/status DRAFT ACTIVE RETIRED, créateur/publication/dates/historique. Un brouillon et une version active maximum par famille ; standard partagé non modifiable. RACI et routes métier validés serveur, registry TS cohérent.
- WBS parent_task_id réel ; durées/dépendances canoniques et calcul PERT, pas déduction du parent par code. Courbe S depuis périodes financières plan/actual/forecast ; futur actual inconnu, jamais interpolé comme réalisé.
- Dossiers costing/order liés aux documents existants ; versions immuables, snapshot économique/order/Project gates figé et contrôle de fraîcheur. Import batch original/hash/version/mapping/lignes source et cibles canoniques.

Ces ajouts sont dans le candidat unique local DB6DBE…20A3, non appliqué au DEV. Les checkpoints qui suivent sont historiques.

## Delta courant — chiffrage persisté dans le candidat UNIQUE

costing_versions(tenantFK,quoteFK,version unique,currency,linesJSON,scope,planning,assumptions,risks,totals,margin_policy,status,created_by/at,published_by/at). DRAFT/PUBLISHED ; inputs immuables, seuls status/publication peuvent changer une fois. Recalcul serveur à création/publication ; vendorID explicite contrôlé tenant. Pas de second Quote/Order et aucun impact billingLOT5. Private RLS sans clientCRUD ; deux opérations via command existante/guard/audit/idempotence. Read-model ne renvoie que résumés50versions liées aux devis du lot autorisé.

1D321B4F2DC8A835FFBF377B0E5BC76B98F60062B9F29AB859E8EEB8350916A3 localPG17.6 z PASS,rollbackAE80…2AFE ; n’est PAS un gate final. Snapshot décision/GO dossier publié/fraîcheur/éditeur/import restent ouverts. Les descriptions F4A7 et antérieures ci-dessous sont historiques.

## Checkpoint LOT6B courant — sources vs contrats

Sources canoniques LOT1/3/5 et documents/opportunités/projets existants conservés ; aucun second objet commercial. ProcessCatalog et les 35 templates sont des définitions, pas des tables d’instances exécutées. 12 schemas Excel V1 alimentent le lecteur/mapping local.

CostingLine est un contrat typé : identification/lot/désignation/type/fournisseur/unité/quantité/coût/prix/référence/commentaire et valeurs dérivées. Quantité6 décimales, montants2 ; calcul BigInt arrondi par ligne puis sommation. EconomicSnapshot contient costingVersion et copie indépendante, **non encore persistée**. À implémenter : ligne/version publication immuable et références devis/decision, order lines et écarts, fraîcheur dossier/revue et révision explicite.

Import preview conserve index de ligne source, hash fichier, mapping, état des cellules ; un UUID n’est pas une autorisation. Confirm/write/audit/batch idempotent serveur non activés. PDF/document extraction restent contrat, aucune donnée déduite silencieusement.

Candidat SQL intermédiaire F4A736E0D9FDD6EE8C784269DE05361D13823CDE5B51259EE3091A670BF4944A localPG17.6 x PASS ; contient les guards/revues/documents/livraison/N/A déjà consolidés, **pas encore les nouveaux moteurs chiffrage/import**. Les SHA des checkpoints ci-dessous sont historiques, non autorisables.

## LOT6B — état candidat intermédiaire courant (remplace le brouillon ci-dessous)

Sources uniques : external_organizations (roles[]/addressJSON) + contacts (FK explicite), commercial_opportunities, commercial_documents et project_projects. Quatre commandes CRUD annuaire et trois documents réutilisent les tables existantes. Aucun nouveau plan/source client/prospect. Champs non canoniques non simulés dans les formulaires.

Commercial documents : client_accepted_at + client_acceptance_reference ; preuve et accord immuables après approbation, trigger direct FK tenant et suppression protégée. Gate reviews : revision identity privée définit l’ordre des revues ; seule la plus récente du type est effective. Snapshot conversion conserve quote accepté, CA/coût/prix/marge/devise et documents liés. Aucun champ paiement/ressources absent inventé.

Candidat courant3C755931461D7CC1619B13D9571800CEC26791D4606FDEF6C1D1E697C17E803C, rollbackB452645932D4BBDCEBE423B54183091D7798EF380E48FAC6BBDA1DB49C5083B8. Replay20261003s vérifie également organisations/contacts et restaure explicitement les trois séquences publiques/Auth/Storage dans le clone neuf. Rollback SQL refuse les données LOT6B committées ; un futur rollback distant exige réconciliation/backup, jamais effacement automatique d’audits.

## LOT6B — brouillon local, non appliqué

Une opportunité reste dans commercial_opportunities, un devis/une commande/un contrat dans commercial_documents, un tiers dans external_organizations. Code canonique existant réutilisé pour le chrono serveur ; ajout minimal candidat estimated_cost/currency/description/archived_at et client_accepted_at. Aucun nouveau stockage prospects/offres/commandes, aucun changement de leurs fixtures historiques.

Schema privé p6one_delivery : compteurs/politiques par tenant-type-année, commandes idempotentes par actor/request, templates immuables versionnés, revues tenant et politiques de livraison. RPC publiques invoker, fonctions sensibles privées avec auth/tenant/module/permission/scope vérifiés. Conversion unique (tenant, opportunity_id), snapshot immuable de source, troisième partie canonique conservée, pas de copie client par matching.

Replay local PG17.6 et retrait du candidat vide : empreintes relationnelles/colonnes/ACL/RLS/fonctions identiques. Les séquences d’audit ne sont pas incluses dans cette empreinte : ce résultat ne constitue pas encore une preuve de rollback snapshot complet. Candidat intermédiaire FC3577CD09FC342B6804C7D319AE85F6C55C0599A6169FBE72439316092B935D, jamais autoriser ce hash comme final.

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.


## LOT5 — décisions finales ACTUELLES — 2026-10-02

Ce bloc remplace les décisions commerciales LOT5 antérieures. Garantie **12 mois**, Education **7,99 € TTC de travail**, licences contractuelles distinctes des limites techniques. Anciennes valeurs 24 mois / 8,99 € et SHA C42CCE4F… / 79D709… OBSOLÈTES : ne pas appliquer.

Candidat final unique : `candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql`.
SHA-256 : `B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2`.
Rollback : `candidates/P6ONE_V18_LOT5_ROLLBACK.sql`, SHA `586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7`.
LOT0–4 PASS conservés ; LOT5 IN_PROGRESS pré-GO. Aucun SQL LOT5 distant, aucun LOT6.

Réutilisation sources LOT1/3/4 ; 8 tables privées p6one_commercial : education_eligibilities, discount_versions, subscription_changes, enterprise_contract_overrides, pricing_versions, price_guarantees, feature_catalog, license_contracts. Nouveaux prix/version/tax_basis/pricing_unit ; garantie snapshot12mois immutable avec promotion_status projeté. licensed_seats contractualisées, technical_limit séparée. 8 nouvelles versions publiques et 8 clés registry fines ; 33 features canoniques. Aucune table AI ledger inutile : contrat typed AiUsageLedger + adaptateur LOT11 futur, jamais donnée de consommation inventée. Auth/Profile/MFA/memberships courants inchangés par installation.

## Historique conservé — les anciennes décisions LOT5 ci-dessous ne font plus foi

## Consolidation commerciale finale — 2026-10-02 (fait foi)

Réutilisation platform_plans/platform_plan_versions/canonical_plan_entitlements : 4 versions v3 lancement et 4 v4 standard futur, sans réécriture v1/v2 ni réaffectation de souscription. pricing_versions référence plan_version_id (aucun prix dupliqué), type LAUNCH/STANDARD_FUTURE, status ACTIVE/DRAFT, guarantee_months, promotion_source, conditions_label. price_guarantees référence tenant/subscription/pricing_version/cycle et conserve promotional_price_cents, promotion_started_at, promotion_guaranteed_until, source, acteur et motif. Snapshot immuable, 24 mois calculés depuis chaque début ; prix dérivé de la version canonique. feature_catalog décrit 31 sous-capacités reliées par FK au registre d’entitlements ; les 3 clés IA sont désactivées, allocation commerciale uniquement en quota metadata. Sept tables privées au total, pas de justificatif Education stocké.

Candidat unique révisé : C42CCE4F7003FFB9DBDA53E4E2850BC67ADC9BA399FCE8676FFA1ECF16597995. Ancien SHA 79D709... obsolète, NE PAS appliquer. Gate : P6ONE_V18_LOT5_GATE.md. Aucun SQL LOT5 distant ; LOT6 non démarré.

## Historique pré-consolidation conservé

## Delta LOT5 local, non installé

Plans, versions, souscriptions, registry/plan entitlements et vue seats existants réutilisés. Quatre nouvelles versions 3 sans remplacement de v1/v2 ni déplacement automatique des souscripteurs.

Schéma privé p6one_commercial : education_eligibilities (tenant/personne/condition/état/dates/méthode/vérificateur, aucun justificatif), discount_versions (offre/version/plan/cycle/prix/statut/dates), subscription_changes (abonnement cible/version/échéance/action/état/motif/auteur), enterprise_contract_overrides (contrat/capacité/quota/dates/motif, aucune activation).

FK vers objets canoniques, RLS deny default et accès exclusivement par contrats gardés. Pas de copie fonctionnelle des memberships, grants, ressources ou personnes. Trial = lifecycle 15 jours, pas un plan. Dates de membership incluses dans la comptabilité seats.

Voir SUBSCRIPTION_MODEL, PRICING_MODEL et gate LOT5 pour la portée exacte et l'absence de mutation distante.

## Sources canoniques

- Tenant: `organizations`.
- Auth User: `auth.users`.
- Profile: `profiles`, projection d'identité, jamais source d'autorité.
- Membership: `organization_members`.
- Platform authority: `platform_superadmins` + `is_platform_superadmin()`.
- Rôles/permissions/scopes/modules/statuts: registres `canonical_*_registry`.
- Permissions par rôle: `canonical_role_permissions`.
- Entitlements de plan: `platform_plans`, `platform_plan_versions`, `canonical_plan_entitlements`.
- Grants ciblés: `canonical_access_grants`.
- Subscription tenant: `platform_subscriptions`.
- Seats: vue `canonical_tenant_seats` avec `limit/reserved/used/available`.
- Audit: `canonical_audit_events`, immutable.
- Commerce: `external_organizations`, `contacts`, `commercial_opportunities`, `commercial_documents`.
- Projects/Actions/Risks/Quality/Finance: tables `project_*` existantes réutilisées.
- Resources: `hr_employees` et catalogues HR existants.
- Documents: `platform_document_catalog` + `document_versions`.

## Identité et autorisation

`Auth User -> Profile` n'accorde aucun droit. Les droits viennent de:

`Tenant boundary -> Plan entitlement -> Role permission -> Scope -> Allow/Deny grant`.

Le deny explicite gagne. Un scope spécifique exige un grant actif. Le Founder global est résolu côté serveur par registre, jamais par membership artificiel.

## Tenants canoniques

| Tenant | Plan | Projet | Ressource |
|---|---|---|---|
| ASTERIA INDUSTRIES | Business 360 | Ligne Atlas 4.0 | Sophie Delmas |
| NEXA CONSEIL | Pro | Cap Horizon | Nora Kerjean |
| ORION FREELANCE | Solo | Collection Azur | Camille Roussel |

Chaque tenant possède des tiers, contacts, opportunités, devis/commandes/contrats, projet, actions, livrable, risques, audit, non-conformité, finance et document distincts.

## LOT6A — sources métier et projections

Voir CROSS_MODULE_OBJECT_MAP pour 70 bindings ; BUSINESS_ARCHITECTURE et MODULE_MAP pour consumers/gaps. Action=project_actions, Risk=project_risks, Resource=hr_employees, ThirdParty=external_organizations ; Task=project_tasks distinct d’Action. Time source cible RH, allocations legacy à mapper. Invoice et CashReceipt ne sont pas des agrégats de périodes ; aucun ledger créé maintenant. DocumentVersion parent doit être vérifié avant adaptation catalogue. Les prix/version/entitlements/seats LOT5 restent inchangés.

## LOT6B — candidat économique local

- `commercial_documents` reste la source du devis/commande/contrat ; `quote_versions` capture les véritables révisions de contenu, pas les changements de statut ou l’accord client.
- `costing_versions` référence le devis et sa version ; lignes13types, monnaieISO, totaux serveur en centimes, quantité6décimales/prix2, périmètre/planning/hypothèses/risques, conditions livraison/paiement/livrables/qualité/clauses et politique marge capturée. DRAFT→PUBLISHED uniquement ; toute révision crée une version.
- `margin_policies` gouvernance tenant, versions35/25par défaut. Aucun changement rétroactif des chiffrages.
- `order_versions` référence la commande canonique et le chiffrage ; lignes avec liaison explicite à la ligne vendue, échéance/livrable/jalon/statut/commentaire ; totaux et écarts recalculés serveur. Révision invalide les anciens GO ORDER/HANDOVER.
- `gate_reviews.economic_snapshot` immuable contient quote_version_id/costing_version_id et, si applicable, order_version_id, conditions/écarts/totaux/temps. Process définition DRAFT distincte de l’exécution des revues. Conversion idempotente avec prix commandé, coût estimé issu de l’offre revue et provenance/écarts préservés.
- Tables privées RLS sans accès CRUD client ; API contexte tenant serveur + invokerRPC public → fonction privée definer durcie. Pas de nouveau compte Founder ni membership artificiel. SQL distant non appliqué.
