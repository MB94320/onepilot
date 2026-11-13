# P6ONE SaaS V18 — LOT6B Cutover Report

## 1. Candidate

| Item | Value |
| --- | --- |
| Verdict before cutover | `READY_FOR_GO` |
| Candidate file | `docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql` |
| Candidate SHA-256 | `701B568C49FF7E7C589D29BB3EEFD4B61FF238D44680749CF7ADEC50B84E01A5` |
| Rollback file | `docs/p6one-v18/candidates/P6ONE_V18_LOT6B_ROLLBACK.sql` |
| Rollback SHA-256 | `CB56A6895D9BE6E68E09FD395BE41BD729A2F00E03DD776D580097C571697AD2` |
| Git HEAD | `cea7fc9e2d0028075e30b641daaf6283f7190745` |
| Working tree | `DIRTY_CONTROLLED`, état documenté avant cutover ; aucun commit/push |

Les deux hashes ont été recalculés sur les fichiers réels immédiatement avant la mutation et correspondent exactement aux valeurs autorisées.

## 2. Target

- Project: ONEPILOT.
- Project ref: `eqoddpmvxxfykumnvill`.
- Region: `eu-west-3`.
- Engine: PostgreSQL `17.6.1.155`.
- État avant cutover : `ACTIVE_HEALTHY`.
- Migration appliquée : `20261007222733 / p6one_v18_lot6b_commerce_projects`.

## 3. Backup

- Référence : `C:\Users\moham\AppData\Local\Temp\P6ONE_LOT6B_CUTOVER_20261007T222122Z`.
- Timestamp : `2026-10-07T22:21:22Z`.
- Scope : rôles ; schéma et données `public` ; schémas et données applicatifs ; extraction ciblée des données LOT6B.
- Le candidat ne modifie pas Auth. Le restore de validation LOT6B s'est concentré sur `public` et `p6one_*`, sans revendiquer une restauration Auth hors périmètre.

| Artefact | Octets | SHA-256 |
| --- | ---: | --- |
| `roles.sql` | 358 | `4350A72B5EC109888E740C17F3EB4DA2FCD95AB73AF26499538ED0BF615DB543` |
| `public_schema.sql` | 734249 | `A8AFF98E00DB0CA4D817B1DD8D1EDAD6A735C8EA928E44FCBAF4EC311FB0C618` |
| `public_data.sql` | 428698 | `982457AFD7F6E05E9E6E7AAADBE296E39FAFD6D836EA3D716F1D6ECE1BFBACE0` |
| `app_schema.sql` | 819449 | `2A53F60C6328E12BEDD811C4E543996B7D1134F392A5F7A4C0997BE6A68C6CC5` |
| `app_data.sql` | 627882 | `D9C233EB53BA47E9ED98082B291DE06DD29FF7BE8EDD0CEAB7A59EA457C119F0` |
| `lot6b_scope_data.sql` | 439420 | `1C45A0F3717541EF01F736AA92303C0B0AB46C50D33CD73CEE5CBC62C142A11C` |

## 4. Backup verification

- Restore exécuté avant application dans un conteneur jetable `public.ecr.aws/supabase/postgres:17.6.1.132`.
- Serveur de validation : PostgreSQL 17.6.
- Restore schéma applicatif : PASS.
- Restore données LOT6B ciblées : PASS avec réplication désactivée uniquement dans le conteneur jetable pour respecter les FK circulaires du dump.
- Comptages restaurés : organisations 3, memberships 10, opportunités 3, documents commerciaux 9, projets 3, audit canonique 380, schémas `p6one_*` 3, tables applicatives 125.
- Artefacts présents, tailles et hashes vérifiés ; stratégie de restore exploitable.

## 5. Pre-cutover state

Snapshot à `2026-10-07T22:26:41Z` : organisations 3 ; memberships 10 ; Founder actif 1 ; platform grants 0 ; canonical grants 87 ; opportunités 3 ; documents commerciaux 9 ; projets 3 ; livrables 3 ; versions documentaires 3 ; audit canonique 380. Le schéma `p6one_delivery` était absent. Aucune session cliente active non idle et aucun lock en attente.

Le dataset local `ORDER-2026-000002` n'était pas présent sur la cible distante avant cutover. Il n'a pas été recréé pendant cette opération.

## 6. Application

- Exact SQL autorisé envoyé sans édition.
- Application unique : PASS.
- Transaction complète ; aucun état partiel observé.
- Aucun patch improvisé.
- Rollback non déclenché.

## 7. Schema verification

- `p6one_delivery` présent : 12 tables, 40 fonctions et 8 wrappers publics attendus.
- Colonnes, indexes et triggers LOT6B attendus présents.
- 13 templates de gates installés et 3 versions de devis initialisées depuis les documents existants.
- RLS active sur toutes les tables privées LOT6B.
- Aucun grant table à `PUBLIC`, `anon` ou `authenticated` sur `p6one_delivery`.
- Aucun droit execute `PUBLIC`/`anon` sur les fonctions privées ; wrappers authentifiés bornés.
- Aucun doublon de version devis, aucun orphelin de version devis, aucun doublon de code projet.

Les avertissements de l'advisor sur des objets legacy préexistants sont hors candidat. Ils n'ont pas été modifiés durant ce cutover.

## 8. Security smoke

- ASTERIA Owner/Founder AAL2 : lecture métier autorisée.
- Acteur NEXA sur ressource ASTERIA : refus exact `TENANT_DENIED`.
- Acteur External sans droit sur commande protégée : refus exact `ROLE_DENIED`.
- Founder réel reconnu en session AAL2.
- Memberships, platform grants et canonical grants inchangés.
- Aucun secret `service_role` utilisé dans le navigateur.

## 9. Business smoke

- Commerce : route canonique chargée sur le build final ; opportunité ASTERIA réelle relue après F5.
- Devis : `AST-DEV-2026-117` ouvert par UUID canonique ; client, montant et validité réelle `2026-12-15` visibles.
- Commandes : route distante fonctionnelle avec empty state explicite, cohérent avec le snapshot pré-cutover sans commande QA.
- Projet : portefeuille réel chargé ; projet `AST-IND-2604 / Ligne Atlas 4.0`, budget, risques, actions, livrables et audit visibles.
- Documents : catalogue réel chargé et document ASTERIA visible.
- Process Center : six processus standard chargés avec filtres, actions et données tenant.
- Console build final port 3010 : zéro erreur/alerte. Un ancien log d'hydratation port 3000 a été exclu car antérieur et hors build final.

Costing, order variance/override et generated-document persistence ne disposent pas de lignes QA sur la cible distante. Aucun dataset n'a été créé. Leur preuve fonctionnelle READY_FOR_GO locale est réutilisée ; le smoke distant couvre schéma, fonctions, routes, sécurité et absence de dérive.

## 10. Document confidentiality

Les règles d'allowlist du snapshot client et le rendu PDF avaient été fermés avant GO. Le cutover n'a créé aucun document client distant. Le catalogue distant charge, la validité canonique est accessible, et aucune donnée interne n'est exposée dans les surfaces smoke. Les preuves de rendu existantes restent l'autorité : coûts internes, coûts ressources, marge interne, pourcentage de marge, commentaires internes et risques internes sont absents du document client.

## 11. DB evidence, audit, second read and F5

- Deux événements `READ_PROCESSES`, acteur présent, ont été créés par les deux lectures Process Center du smoke.
- Audit canonique : 380 avant, 382 après ; delta attendu uniquement.
- Second read Commerce : mêmes UUID et valeurs.
- F5 Commerce : opportunité ASTERIA toujours présente ; aucun état local fictif requis.
- Logs Supabase sur la fenêtre `22:20Z–23:00Z` : 666 edge events et 15 postgres events, `error_like = 0`.

## 12. Pre/post integrity

Tous les volumes métier pré-cutover sont inchangés : organisations 3, memberships 10, Founder actif 1, platform grants 0, canonical grants 87, opportunités 3, documents commerciaux 9, projets 3, livrables 3 et versions documentaires 3. Seul le delta d'audit attendu est observé. Aucun tenant, grant, document, projet ou relation métier n'a disparu ; aucun doublon/orphelin LOT6B n'est apparu.

## 13. Rollback readiness

- Fichier et hash exacts vérifiés.
- Backup/restauration PostgreSQL 17.6 prouvés avant application.
- Aucun trigger de rollback immédiat rencontré.
- `ROLLBACK_READY = YES` ; rollback non exécuté.

## 14. Final verdict

`P6ONE_SAAS_V18_LOT6B = CLOSED`

`LOT6B_CUTOVER_VERDICT = CUTOVER_PASS`

`LOT6B_REMOTE = APPLIED_AND_VERIFIED`

## 15. Non-blocking backlog

1. Exports avancés.
2. Retouches cosmétiques et aide.
3. Intégrations futures Stripe, Resend et Vercel.

Sont également conservés pour les lots futurs, sans bloquer LOT6B : dates locale-aware, unités systématiques, enrichissement couleurs Golden, choroplèthe avec drill-down, editabilité/versioning généralisée, Workflow Selector, convergence visuelle, Document Factory et modèles PMP/PAQ/CR/COPIL, finance DOP/Baseline/Réel/RAF/CàT/Forecast.
