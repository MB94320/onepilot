## Arbitrage Founder du 03/11/2026 — APPLIQUÉ, priorité sur le prix Pro antérieur
Solo9,90€TTC/mois(99€/an),Pro24,90€HT/licence/mois(249€/an),Business36034,90€HT/licence/mois(349€/an),Enterprise surdevis. Pro v5 append-only publié après GO conditionnel exactC584356B;lesversionsanciennesetabonnements restentintacts. Lesancienstableauxci-dessous sontconservés pourhistorique etnefixentplusleProdelancement. LaRPC nepubliequeledernierprixapprouvéapplicable dechaqueoffre;aucunDRAFTfutureprisparmaximumversion. Reçu subscription-four-offers-v3-applied-20261103.json. Aucunpaiement,abonnementexistant,Auth/MFA/RLS/grantmodifié.

# P6ONE SaaS V18 — Pricing model — LOT5 LIVE

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.

## LOT5 — décisions finales ACTUELLES — 2026-10-02

Ce bloc remplace les décisions commerciales LOT5 antérieures. Garantie **12 mois**, Education **7,99 € TTC de travail**, licences contractuelles distinctes des limites techniques. Anciennes valeurs 24 mois / 8,99 € et SHA C42CCE4F… / 79D709… OBSOLÈTES : ne pas appliquer.

Candidat final unique : `candidates/P6ONE_V18_LOT5_SUBSCRIPTION_CANDIDATE.sql`.
SHA-256 : `B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2`.
Rollback : `candidates/P6ONE_V18_LOT5_ROLLBACK.sql`, SHA `586F4BEE183D079114D452FA509D0A2B7ABDABACBD6E45D376A19D6C114CA6A7`.
LOT0–4 PASS conservés ; LOT5 IN_PROGRESS pré-GO. Aucun SQL LOT5 distant, aucun LOT6.


| Offre | Lancement mensuel | Lancement annuel | Standard futur mensuel | Standard futur annuel | Unité |
|---|---:|---:|---:|---:|---|
| Solo | 9,90 € | 99 € | 12,90 € | 129 € | TTC / utilisateur individuel |
| Pro — Recommandé | 19,90 € | 199 € | 24,90 € | 249 € | HT / licence utilisateur |
| Business 360 | 34,90 € | 349 € | 39,90 € | 399 € | HT / licence utilisateur |
| Enterprise | Sur devis | Sur devis | Sur devis | Sur devis | Contrat explicite |

Annuel = 10 mensualités pour 12 mois. Toujours deux décimales mensuelles. Les prix de lancement sont les versions 3 ACTIVE **après installation autorisée** ; les versions 4 standard futur sont DRAFT. Aucune date globale de bascule inventée, aucun paiement/prorata/TVA calculé artificiellement.

## Garantie individuelle, pas remise globale intemporelle

`pricing_version`, `promotional_price_cents`, cycle, `promotion_started_at`, `promotion_guaranteed_until` (12 mois calendaires UTC, date bissextile contrôlée), `promotion_source`, acteur/motif.
Projection `promotion_status` = GUARANTEED / TRANSITION_REQUIRED. Une version publiée ou souscrite est immuable ; l'échéance ne modifie pas automatiquement le prix ni l'accès. Le changement de cycle conserve le début d'origine. Nouvelle version / consentement explicite pour transition ; conditions juridiques finales à valider séparément.

## Solo Education, même offre individuelle

Solo couvre freelance, indépendant, consultant solo, étudiant, alternant, stagiaire, porteur de projet, projet école/stage et jeune entrepreneur.
`plan=SOLO + eligibility=EDUCATION + discount=EDUCATION_PRICE`.
Tarif de travail configurable : **7,99 € TTC/mois**, version 1 DRAFT. La carte affiche « Tarif Education : 7,99 €/mois* » et « *Sous réserve d’éligibilité », le catalogue annonce clairement que la remise n'est pas activée. Pas de plan Student, pas d'annuel Education inventé, pas de remise appliquée ni bouton mort de vérification.

Éligibilité : PENDING / VERIFIED / REJECTED / EXPIRED / REVOKED ; vérification datée, durée de validité, méthode, vérificateur. Métadonnées minimales, aucun justificatif conservé automatiquement. Expiration → notification/transition future ; jamais coupure fonctionnelle brutale. Solo/Education reste une licence.

## Quantité facturable

`licensed_seats` = quantité contractuelle explicite, pas `included_seats`.
Exemple standard Business : 50 × 39,90 = **1 995 € HT/mois**. Cet exemple n'attribue pas 50 licences à ASTERIA.
Contrat ASTERIA/NEXA non renseigné : UI explicite, disponible non calculé à partir de 50/10 techniques. Solo = 1.
Prix unitaire, cycle, quantité, dates et version restent séparés.

## Abonnements conservés

Lecture DEV actuelle : ASTERIA Business v2 annuel 399 €, NEXA Pro v2 annuel 249 €, ORION Solo v2 annuel 149 € (équivalent catalogue mensuel historique 14,90).
UI : **Ancien tarif souscrit / version précédente. Ce n’est pas le tarif standard actuel.**
Aucune réaffectation v2→v3, aucune garantie ou licence payante inventée. Le site public n'est pas modifié.
P6ONE/Supabase reste source fonctionnelle ; Stripe LOT10 sera source financière, pas source des droits.

## Coûts et disponibilité

Voir P6ONE_V18_AI_COST_POLICY.md : cible IA 5%, plafond 8% du CA HT réel éligible. Pas de provider connecté, ni MRR/ARR/churn fictif. Frais carte/Billing/SEPA = paramètres versionnés selon futur contrat fournisseur ; pas de taux supposé appliqué.
