# P6ONE SaaS V18 — Master Plan

## Trajectoire canonique

1. LOT 0 — Reset DEV canonique: `PASS`.
2. LOT 1 — Canonical Core / Multi-tenant / IAM: `PASS`.
3. LOT 2 — Golden Shared Components : PASS.
4. LOT 3 — Administration : PASS.
5. LOT 4 — Profile : PASS.
6. LOT 5 — Plans/Subscriptions/Entitlements : PASS, cutover déjà appliqué une fois.
7. LOT 6A — Architecture métier et Golden commun : PASS pour les fondations/contrats et le polish UI local ; 379/379 tests et recette navigateur finale A/B/C PASS. Les moteurs CONTRACT_ONLY restent explicitement futurs.
8. LOT 6B — Commerce + Projects ; LOT 6C — RH/Resources + Skills + Quality ; LOT 6D — Finance + Documents + Pilotage ; LOT 6E — Unification/Golden/cross-links. Non démarrés.
9. LOT 7 — True E2E cross-module ; lots externes selon gates dédiés, Stripe LOT10, IA LOT11.
10. LOT 12 — Platform Foundation Acceptance, verdict réservé.

## Socle livré par LOT 1

- trois tenants canoniques et datasets distincts;
- IAM fondé sur Auth User, Profile, Membership et rôle canonique;
- autorisation `tenant AND entitlement AND role AND scope/grant`;
- plans/version/entitlements/seats distincts des rôles;
- RLS deny-by-default, RPC et Edge server-mediated;
- audit canonique immutable;
- registries et services TypeScript partagés;
- sélection globale Founder sans membership artificiel.

## Garde permanent

- une donnée, une source canonique;
- tenant boundary avant toute logique métier;
- Founder par registre serveur, jamais par email/UUID codé en dur;
- aucun `service_role` dans le navigateur;
- aucune action visible sans handler, navigation ou submit réel;
- aucune refonte Admin/Profile complète avant LOT 2 + LOT 3;
- aucun Stripe, Vercel ou Resend dans LOT 1.

## Gate suivant

`NEXT = CONTINUE LOT6A` : revue Founder du package et des gaps, puis instruction explicite avant LOT6B. Aucun candidat SQL LOT6A ni nouveau cutover. LOT6B n’est pas démarré automatiquement.
