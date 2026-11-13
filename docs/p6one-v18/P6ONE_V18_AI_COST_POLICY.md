# P6ONE SaaS V18 — AI cost control / economic contracts — LOT5

## État actuel — LOT5 activé et accepté — 2026-10-03

P6ONE_SAAS_V18_LOT5 = PASS (fondation). GO humain reçu ; candidat exact B417D5AAB68F8889DDEB250F4FA8B94C31B0474F7E66AA95D5D6878A6D6B63F2 appliqué seul à eqoddpmvxxfykumnvill le 2026-10-02T22:21:54Z UTC. Backup privé courant/restore141tables/PG17.6/replay264cellules/refus réapplication/rollback exact PASS. Installation : 8tables,14fonctions privées,3RPC INVOKER,9triggers,12policies restrictives. Invariants Auth/Profile/MFA/registry/memberships/subscriptions/invitations/Storage/ACL pré-post intacts.

Recette LIVE : RPC8profils/anon,6directions cross-tenant/read/write/UUID/Qualité RPC DENY ; catalogue8versions/33features et secondread ; ChromeA/B/C3/3/F5/Golden/quatre tailles lightdark ; Founder réel plateforme3tenants et chacun en scope tenant sans voisin, MFA existant conservé. 170/170 tests impactés, TSC, ESLint ciblé, build, diff PASS. Aucun abonnement ni contrat/garantie QA attribué : A/B/C restent v2/399-249-149annuel/utilisés5-4-1/réservés0. Tests positifs du lifecycle et des mutations : PG17.6 LOCAL, pas de mutation commerciale positive distante. Education DRAFT et IA PLANNED/non exécutée ; Stripe/Resend/Vercel/LOT6 non commencés. Détails et limites : [activation LOT5](P6ONE_V18_LOT5_ACTIVATION.md). Les blocs pré-GO ci-dessous sont désormais historiques, pas l'état d'activation.

## Disponibilité honnête

LOT5 prépare politique, contrats serveur, registry et tests. Aucun SDK/provider/agent/ledger de production connecté. Toutes fonctions IA PLANNED et exécution disabled dans le SQL ; LOT11 devra fournir les adaptateurs durables avant activation. Aucune facture ou consommation synthétique ne devient vérité produit.

## Budget tenant / utilisateur

Cible ≤5% du **CA HT réel** de l'offre éligible ; plafond strict 8%. Solo : allocation zéro. Ne pas calculer depuis CA TTC, prix catalogue ou licences techniques.
Unité coûts : micro-euros entiers, BigInt pour les multiplications/divisions. Réservations en cours incluses dans le budget.
Allocation, consumed, reserved, remaining, periodId, startsAt, resetAt et coût réel/réservé à résoudre serveur par tenant ET utilisateur ; aucun identifiant ou autorité issu du client.
Seuils d'utilisation : <60 normal ; 60–<80 information ; 80–<95 alerte ; 95–<100 critique ; ≥100 bloqué. Une requête dépassant quota ou plafond est refusée AVANT provider.
Pacing interne : >30% de l'enveloppe sur sept jours ; pas pénalité opaque appliquée aujourd'hui.

## Contrat avant appel

executeGuardedAi : Auth + tenant + version + delivery + IAM → classification serveur → plafond coût/tokens/outils → réservation atomique tenant/user → appel borné → settlement ledger.
Réservation sous verrou atomique/idempotent obligatoire dans le futur adaptateur ; erreurs ambiguës gardent la réservation jusqu'à réconciliation. Retry requiert réservation nouvelle, pas fallback gratuit.
Test concurrent local du contrat de repository : trois appels concurrents ne produisent qu'un appel autorisé lorsque le budget n'en permet qu'un. Ce test n'est pas une preuve de provider/ledger durable déjà déployé.
Luna prioritaire ; Sol uniquement tâche complexe autorisée serveur. Pacing réduit Sol non essentiel. Toutes limites outils/retries dans le plafond de coût.
Ledger : tenant, user, subscription, plan, feature, agent, provider, model, input/cached/output tokens, tool cost, estimated/actual provider cost, timestamp, period, reservation.

## Renouvellement

Période mensuelle, date suivante UTC calendaire et fin de mois contrôlée. Nouveau periodId, nouvelle allocation, historique conservé. Réservations en vol doivent être rapprochées avant clôture.
UI non connectée affiche Non disponible — LOT11, pas compteur/quota/renouvellement fictif. Messages français de quota épuisé disponibles dans economics.ts.

## Analyse économique future

Revenue HT, frais paiement, AI provider, allocation infrastructure et support → marge contributive. Si une source est NULL, résultat Non disponible, jamais zéro inventé.
Contrat configurable frais carte/Billing/SEPA, plafonds éventuels, date d'effet et source. Aucune intégration Stripe dans LOT5.

## Hypothèses coûts à renseigner depuis contrats/factures

Supabase Pro : database/Auth/Storage/backup ; Vercel Pro : hosting/runtime ; Resend : e-mail ; Stripe carte/SEPA/Billing : paiement ; domaines/DNS ; monitoring/backups/support ; Qonto/banque ; comptabilité ; juridique ; assurance.
Aucun montant fournisseur figé ou facture prétendument réelle dans ce lot. Chiffrage futur doit citer les tarifs officiels datés et les factures réelles.
Optimisations futures conditionnelles : benchmark Cloudflare si facture Vercel significative ; conserver Supabase tant qu'adéquat ; Resend Free→Pro selon volume ; option R2 pour backups ; Qonto Basic si besoin réel couvert.
Ce sont des pistes économiques, PAS des migrations/intégrations exécutées. Stripe LOT10, IA LOT11, conformité/conditions commerciales dédiées.
