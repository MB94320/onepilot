# Quality Target / Audit — delta de recette du 14 octobre 2026

État : **IN_PROGRESS — aucun freeze**. Le build précédent ne couvre pas ce delta. NOVA reste Actif, clôture NOGO24, E1 partielle et ACT9 critique ouverte. Aucune mutation de production, aucun secret JWT/service-role, aucune signature de jeton, aucun changement des rôles/grants/memberships/ACL/RLS.

## Source et catalogue

Source déjà extraite sans macros : 73 diapositives, 22 thèmes, 175 questions Q001–Q175 sans trou/doublon. Matrice : `P6ONE_AUDIT_QUALITY_TARGET_SOURCE_MAP.md`. Catalogue applicatif `qualityTargetCatalog.ts` V1 : 153 reprises,22 adaptations, aucune suppression/fusion/NA/obsolescence. Descriptions des 22 thèmes maintenant issues des pratiques source, pas des placeholders.

`SOURCE_THEME_COUNT=22`, `SOURCE_QUESTION_COUNT=175`, `P6ONE_THEME_MAPPED_COUNT=22`, `P6ONE_QUESTION_MAPPED_COUNT=175`, `REUSED_COUNT=153`, `ADAPTED_COUNT=22`, `MERGED_COUNT=0`, `NA_COUNT=0`, `OBSOLETE_COUNT=0`, `P6ONE_2026_ADDITION_COUNT=0` **questions**. Les compléments de gouvernance ci-dessous n’inventent pas de nouvelles questions ni d’obligations ISO.

## Architecture livrée dans ce delta

- Mêmes masters `project_audits`, `project_audit_themes/questions/responses`, `project_actions`, `project_nonconformities`. Aucun master parallèle.
- Snapshot de template/version sur l’audit ; questions/thèmes utilisés immuables ; les futurs changements ne modifient pas les réponses historiques.
- Réponses Oui/Partiel/Non/NA séparées de la décision. Oui1,Partiel0,5,Non0,NA exclu ; aucune pondération cachée. Seuils non arrondis 80/65.
- Calcul partagé `auditAssessment` et autorité SQL ; incomplet prime sur taux provisoire. 0% est non conforme, pas « non évalué ». Tous NA ne sont jamais conformes.
- Historique des réponses, numéro de révision optimiste, auteur/date serveur ; amélioration Non/Partiel→Oui soumise au droit APPROVE, preuve et actions clôturées/efficacité requise vérifiée.
- Question→0..N Actions du registre canonique, source Audit/Question immuable et lien retour ; NC canonique liée par FK, sans duplication.
- Blocages critiques du projet également conservés dans un Quality Target complet : ACT9 n’est pas levée par une bonne note d’audit. Les segments de thèmes n’attribuent pas artificiellement toutes les actions Projet à tous les thèmes.
- Flèche 22 segments, accès clavier/clic au thème, progression et détails NC/actions/retards/réévaluations. Nouveau workspace Audit et moteur partagés Projet360/Qualité ; CTA Livrable/Risque/NC/Action replacés dans la toolbar du bloc correspondant, bouton CréerAction ajouté.
- Réutilisation des preuves existantes Exigences/WBS/Livrables/Risques/NC/Revues. Sélecteur commun n’expose plus automatiquement les valeurs techniques sous les labels FR.

Les helpers privés créés ont l’ACL effective `{postgres=X/postgres}`. Les RPC publics existants conservent leur signature/owner/ACL et leurs contrôles d’autorisation. Les guards ajoutés appliquent les droits existants ; ils n’en créent pas.

## Preuves nouvelles, pas de replay NOVA

| Preuve | Résultat | Portée |
|---|---|---|
| `quality-target-assessment.test.ts` | 13/13 PASS `1a5e10` | 100/80/79,99/65/64,99/0, NA, Partiel, incomplet, critiques, efficacité, catalogue |
| `quality-target-theme-projection.test.ts` | 4/4 PASS `cdd4fe` avant ajout du5e cas | Snapshot, isolation entre audits, zéro/incomplet, réévaluation, décompte NC unique |
| `quality-target-audit-engine.sql` | PASS `e3b478` | PG17.6, fixtures synthétiques moteur en rollback intégral ; seuils, NA, incomplet, actions, preuve/efficacité, historique/auteur, refus de validation |
| TypeScript | PASS `1a641a` avant derniers raccordements | Pas encore gate final |
| ESLint nouveaux fichiers | PASS `cdd4fe` avant derniers raccordements | Pas PASS lint global |
| Création Audit Chrome Inès Admin | PASS | Normal Auth QA localhost3002, snapshot réel22/175, pas de réponses par défaut |
| Q001 Oui / preuve E1 existante | PASS `ac1c46` | Traçabilité uniquement ; aucune conformité industrielle E1 fabriquée |
| Q020 Non / constat documentaire QA | PASS | Réponse persistée, audit reste incomplet |
| Q114 NA | PASS saisie | Save désactivé sans justification ; non-applicabilité du périmètre QA explicitée, pas du contrat industriel |
| Action depuis Q020 | PASS `9389e0` | Même master Action, auteur normal, relation exacte Audit→Question, responsabilité Sophie, échéance15/10/2026 |

Audit QA créé : **AUD-2026-0001**, `1140cded-ad3c-4ecc-b6bb-af79360a5723`, projet NOVA `7414c12d-a00e-4450-821f-7f09455b868e`. Auditrice déclarée Inès Mareuil — QA, acteur Auth `bbd4e1cb-208d-430e-ab55-d4f278da415c`. Commentaire de fixture explicite.

Action **ACT-2026-0011**, `db6bcf98-21ca-4fd4-973b-347353a2c9dd`, origine audit `1140cded-ad3c-4ecc-b6bb-af79360a5723`, source `audit_response`, question `bb904040-46bd-408c-81d9-9c887798c782` (Q020), ouverte, priorité normale, Sophie,15/10/2026. Ce n’est pas ACT9 ; aucune réserve industrielle levée.

Premiers échecs introduits identifiés et corrigés, pas classés legacy : propriétaire différent du garde Action (migration entièrement rollback puis propriétaire respecté), colonne RH `archived_at` inexistante, types génériques de lignes TS, raw `approved_with_actions` dans une projection historique, segments SVG non exposés comme boutons dans AX. Admin WRITE sans APPROVE est un refus attendu, pas un défaut : Sophie Manager possède déjà APPROVE pour les tests d’approbation. Aucun droit modifié.

QA visuelle a révélé KPI4colonnes tassés dans un drawer desktop et flèche réduite en texte illisible. Correction à la source : grille KPI canonique dimensionnée selon largeur disponible ; canvas flèche lisible défilable, labels non tronqués. La revalidation dark/responsive de ces derniers changements reste à faire.

## Revue experte 2026 — sans nouvelles obligations

| Regard | Contrôle / décision | Suite |
|---|---|---|
| Qualité / Auditeur | Preuve et efficacité distinctes de Done ; état initial conservé | Terminer recette réévaluation et liaison NC |
| Chef / Direction Projet | Réserves ACT9/E1 jamais levées par l’audit ; CTA dans le bon bloc | QA Projet360 après raccordement |
| Commercial / AVV | Quatre thèmes AVV source conservés ; Gate2 NOGO→Abandon distinct du refus client | Acquis commerciaux non rejoués |
| Finance | Absence de coût/réalisé ≠ bonne performance ; aucun chiffre financier inventé par l’audit | Projection acquise, gate final restant |
| Ressources | Propriétaires sélectionnés dans les ressources autorisées, compétences ≠ charge | Aucun élargissement RH |
| PO / Architecte ERP-QMS | Snapshot versionné, relations vers les masters, absence de ressaisie | CRUD/configuration et compatibilité Client encore à fermer |
| Sécurité | WRITE/APPROVE réels, stale guards, tenant/projet/source et ACL privées | Tests deny et versioning supplémentaires restants |
| UX | Flèche actionnable, tables/forms/drawers Golden, NA justifié | Dark/responsive/exhaustivité encore à terminer |

Tags `P6ONE_2026_ADDITION` de gouvernance : snapshots, incomplet sans faux vert, pondération explicite Partiel, autorisation de réévaluation, preuves canoniques et réserve critique Projet. Aucun n’est présenté comme une nouvelle obligation ISO ni comme une question source supplémentaire.

## Reste indispensable avant verdict

1. Finir recette représentative Partiel et plusieurs thèmes, actions multiples, registre Actions/lien retour/F5, liaison NC, efficacité/réévaluation sous flux normal autorisé ; ne pas répondre artificiellement aux175questions.
2. Étendre tests SQL : snapshot/template immuables, denies non-APPROVE/anonymous/cross-tenant, NC majeure, cycle validation/clôture sur fixture structurelle isolée. NOVA demeure NOGO24.
3. Terminer métadonnées d’audit et couverture champ-par-champ, preuves Documents/RACI si accessible, progression de cycle/validation ; retirer le corps legacy sans consommateur seulement après migration certifiée.
4. Dark/responsive390/768/1024/1440, CTA et surfaces projet nouvelles, aide réellement prouvée.
5. Reprendre audit CRUD/configuration interrompu, notamment sélection Client du portefeuille vers le tiers canonique sans mapping automatique, vérifications inter-modules et matrices.
6. Gates techniques finaux et build courant obligatoires, puis documentation/verdict. Le build isolé précédent ne certifie pas ce moteur.

Founder : identité active présente, mais aucun accès normal dans les10fixtures accessibles. `GLOBAL_TEMPLATE_PUBLISH_BY_FOUNDER=NOT_VERIFIED_BY_QA_FIXTURE` ; publication globale non exécutée, aucun contrôle contourné. La préparation tenant-local du catalogue ci-dessus n’est pas une publication de modèle global.
