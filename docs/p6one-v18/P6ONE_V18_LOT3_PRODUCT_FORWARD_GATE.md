# P6ONE V18 LOT3 — gate produit forward-fix (2026-10-01)

P6ONE_SAAS_V18_LOT3 = FAIL : recette produit incomplète. Ne pas réappliquer le cutover acquis, ne pas démarrer LOT4.

## Autorisation demandée

GO P6ONE SAAS V18 LOT3 FINAL FORWARD FIX

DEV uniquement : eqoddpmvxxfykumnvill. Ce GO porte sur le fichier consolidé ci-dessous, pas l'ancien ADMIN_CANDIDATE et pas le fragment PRODUCT_OPERATORS séparément. L'autorisation QA reçue ne couvre pas l'installation de nouvelles fonctions.

- Candidat : candidates/P6ONE_V18_LOT3_PRODUCT_FORWARD_FIX_CANDIDATE.sql
- SHA-256 : 98B59D2B1903AB5C84668FFEA0677B19E15D8F94B312571DC55CB8C1AC5AAB3A
- Rollback : candidates/P6ONE_V18_LOT3_PRODUCT_FORWARD_FIX_ROLLBACK.sql
- SHA-256 rollback : F631EF4F736647B0A91C5FE9612CA500244206785457EDAD175F37487714AF13

Trois définitions existantes modifiées (people, require_context, wrapper command) et un helper privé ajouté, soit huit→neuf fonctions. Installation transactionnelle sans invocation métier, Auth/Profile/MFA/registry/membership/subscription/Storage/RLS/ACL de tables non modifiés. ACL des fonctions seulement, anon/PUBLIC refusés. Preflight dérive empreintes depuis le DEV courant ; collision/refus de réapplication.

## Preuve locale actuelle

lot3-product-proof/forward-final/product-forward-pg17.json : PG17.6 ; statusAndIsolation=true ; operatorsAuditAndSecondRead=true ; rollbackExact=true ; sequenceStateRestored=true. Clone issu du backup privé pré-cutover du jour, installation locale seule du noyau pour établir le baseline. Ce n'est pas un rejeu distant LOT0/1/2/3. Toutes les fixtures sont ROLLBACK.

Statut Founder : actif selon Auth et registre actif/dates, zéro membership conservé. Commandes : profil full_name, modules canoniques/entitlements, grant READ projet canonique + révocation, invitation préparation/annulation sans email, rattachement/détachement explicite par compte/email/tenant/confirmation, demande privacy manuelle/annulation. Audit atomique, refus étrangers, Owner/self/Founder protégés ; sources métier existantes uniquement. Rollback restaure les définitions sans supprimer données/audits.

## Déjà recetté en DEV

Suspendre/réactiver le Member ASTERIA : audits35/38, fail-closed puis accès restauré, DB/refetch/F5. Changer plan Business360→Pro→Business360 annuel : audits41/42, refetch/F5, versioning et historique conservés. Seats A50/0/5/45 ; B10/0/4/6 ; C1/0/1/0. Catalogue/version MD5 inchangés. Six rôles browser PASS ; onze pages pour A/B/C et six frontières RPC PASS. 315 tests, tsc/lint/build/diff PASS. Aucune QA fixture nouvelle persistée, aucun vrai email.

## Reprise après GO seulement

1. Lire STATUS et ce gate ; vérifier SHA final, empreintes des trois fonctions, cible DEV. Nouveau backup privé courant (incluant les quatre audits QA et l'historique abonnements), rollback disponible.
2. Appliquer uniquement ce forward-fix exact une fois ; catalog/ACL/empreintes données, Founder/AAL et sources canoniques vérifiés. Aucune manipulation de facteur MFA ni compte Founder.
3. Raccorder UI/API et seconde lecture de chaque nouveau type (API actuelle accepte seulement quatre commandes) puis recette sous sessions réelles, confirmation/motif, DB/audit/refetch/F5 et restauration des fixtures. Aucun faux SENT/compte Auth/paiement/effacement privacy.
4. Prouver les conséquences d'accès des modules/grants sur les guards réellement utilisés (la preuve de mise à jour DB seule ne les certifie pas) ; si un gap supplémentaire implique SQL, ne pas improviser de mutation hors SHA approuvé. Achever archive/revoke policy, identité ambiguë, zero-dead-controls, responsive/a11y des nouveaux workflows. Aucun PASS anticipé.
5. Revalider scope/rôles/six frontières, tests impactés, docs ; LOT4 seulement si recette globale PASS, puis STOP sans le démarrer.

Les advisors legacy sont classés exactement dans P6ONE_V18_LOT3_LEGACY_ADVISORS.md ; B n'est pas une exemption de sécurité. Le GO du forward ne vaut pas verdict d'acceptation produit.
