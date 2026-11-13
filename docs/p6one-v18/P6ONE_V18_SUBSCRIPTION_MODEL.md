# P6ONE SaaS V18 — Subscription model — LOT5 LIVE

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.

## LOT5 — décisions finales ACTUELLES — 2026-10-02

Ce bloc remplace les décisions commerciales LOT5 antérieures. Garantie **12 mois**, Education **7,99 € TTC de travail**, licences contractuelles distinctes des limites techniques. Anciennes valeurs 24 mois / 8,99 € et SHA C42CCE4F… / 79D709… OBSOLÈTES : ne pas appliquer.

Candidat final unique : `candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql`.
SHA-256 : `B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2`.
Rollback : `candidates/P6ONE_V18_LOT5_ROLLBACK.sql`, SHA `586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7`.
LOT0–4 PASS conservés ; LOT5 IN_PROGRESS pré-GO. Aucun SQL LOT5 distant, aucun LOT6.


## Sources et versioning

Réutilise platform_plans / platform_plan_versions / platform_subscriptions / canonical_plan_entitlements / canonical_tenant_seats. Huit nouvelles versions (quatre v3 lancement, quatre v4 standard brouillon), sans réécriture des versions 1/2 ni des abonnements courants. Catalogue publié et termes souscrits immuables ; grandfathering et historique explicites. Enterprise overrides sont un contrat préparé, pas un sur-droit activé.

## Lifecycle, sans paiement simulé

États existants : trialing, active, past_due, suspended, cancel_at_period_end, cancelled, expired.
Trial = 15 jours de lifecycle, pas cinquième plan.
Changement programmé séparé : SCHEDULED / APPLIED / CANCELLED.
Upgrade immédiat : version ACTIVE, quantité de licences connue, capacité et autorité validées, ancien contrat conservé.
Downgrade / cycle : date future réelle obligatoire ; application explicite à échéance avec nouveau contrôle de capacité. Pas de scheduler/webhook factice.
Cancel à échéance, reactivate avant résiliation effective. Un contrat terminé ne reprend pas automatiquement.
Garantie 12 mois indépendante par abonnement ; échéance de promotion ≠ coupure d'accès.

## Licences, réservation et libération

- Souscrites : quantité contractualisée (Solo/Education 1 ; autres offres inconnues tant que non renseignées).
- Utilisées : personnes Auth distinctes avec membership actif, fenêtres starts_at/ends_at valides, non suspendues/non révoquées.
- Réservées : invitations pending/sent uniques par e-mail normalisé, non révoquées/non expirées ; compte déjà actif non compté une seconde fois.
- Disponibles : souscrites − utilisées − réservées. NULL explicite si contrat inconnu.
- Limite technique : included_seats, indépendante de la facturation et jamais décrite comme licences gratuites.
- READY_TO_SEND réserve ; annulation/révocation/expiration libère ; acceptation remplace réservation par utilisation sans doublon.
- Suspension/révocation/fin d'appartenance libère used ; réactivation exige capacité. Ressource sans compte ne crée pas un second siège.
- Triggers membership/invitation verrouillent le tenant et refusent dépassement du contrat pour les nouvelles versions.
- Contrainte différée sur subscription empêche aussi une ancienne RPC Admin d'affecter une offre payante nouvelle sans contrat ; la commande peut créer subscription puis contrat dans une même transaction.
- Versions v2 gardent leurs limites et workflows acquis ; pas d'inférence commerciale depuis leur plafond technique.

## Autorité / projections

Trois wrappers publics INVOKER : p6_subscription_foundation, p6_subscription_command, p6_feature_authorized.
Read-model platform / tenant / self : auth.uid(), registre/session/MFA et memberships actifs Owner/Admin ; metadata bornées AVANT lecture et contrôle défensif avant sérialisation. Manager/Member refusés sur le control plane commercial. Permissions fonctionnelles restent celles de LOT1.
Commandes Founder-only : quantité contractuelle, garantie, upgrade/downgrade/cycle/cancel/reactivate/apply/cancel_change. Tenant courant obligatoire hors plateforme, payload whitelist, motif non blanc, audit immutable.
Catalogue public commercial ≠ données contractuelles des autres tenants.

## Produit

Tenant : **Mon abonnement** premier, cycle/prix réellement souscrits, version, licences, limites techniques, renouvellement, garantie réelle, bénéfices/modules +N.
Catalogue masqué jusqu'au clic **Comparer les offres** ; F5 revient à l'offre actuelle. Founder plateforme : catalogue/versions et contrats multi-tenant autorisés.
Aucun faux achat/upgrade payé/éligibilité vérifiée, aucune consommation IA factice.

## Recette

PostgreSQL 17.6, clone p6one_v18_lot5_economics_20261002g : 264 cellules, six refus cross-tenant read/write et UUID, contexte Founder global/tenant, SELF, rôle/anon, licences 10/8/1/1 distinctes de 50, réserve/libération/limite, prix DRAFT, immutabilité, audit, rollback exact et reapply refusé.
Huit tables privées RLS, 12 policies Qualité restrictives, RPC historique recalcul d'audit protégée. Aucune Edge redéployée.
STOP au gate P6ONE_V18_LOT5_GATE.md ; backup DEV privé courant et restore PG17.6 à refaire **après GO et avant installation**, pas de db push global.
