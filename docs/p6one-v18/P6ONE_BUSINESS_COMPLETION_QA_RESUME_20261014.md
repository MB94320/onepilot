# NOVA — recette de reprise du 14/10/2026

**IN_PROGRESS — aucun freeze ni verdict final PASS.** Ce rapport est un checkpoint de travail, pas le guide utilisateur final ni une nouvelle preuve industrielle.

## Reprise et frontière de sécurité

Checkpoint du12/10 lu, dernières entrées du14/10 reprises. HEAD `cea7fc9e2d0028075e30b641daaf6283f7190745`, deltas existants conservés. Les premiers appels Git/ports étaient limités par le sandbox : repris en lecture locale autorisée (`3b71da`). Aucun reset/stash/commit/push ; aucune source métier relue.

Les services QA existants sont déjà actifs : app3002, gateway56430, Auth56431, REST56432, clone PG17.6. Aucun redémarrage ni reconfiguration dans cette reprise. Session normale Sophie Delmas / ASTERIA retrouvée, F5 puis lectures autorisées réussies. Aucun secret JWT/service-role lu ou utilisé, aucune signature manuelle, aucun changement Auth/rôle/membership/grant/ACL/RLS. Port3000 et production non utilisés.

## Corrections étroites issues de la recette

1. `ProjectDetailPage` : écarts coût/délai EVM sans bases mesurées = **Non calculable**, pas0€ ; `measuredVariance` commun conserve les valeurs Finance dès que les bases existent. Lecture des forecasts explicites et du réalisé enregistré séparés, primitives existantes seulement.
2. Formulaire Qualité commun : chargement/erreur explicites avant d'afficher propriétaires et actions ; pas de faux registre vide ni UUID transitoire interprété comme owner.
3. Sélecteur commun : référence conservée sans libellé affichée explicitement indisponible, pas code backend brut ; support de chargement accessible, aucun mapping implicite.
4. Écart de compétence non lisible = **Non calculable — évaluation non disponible**, pas niveau0 ni conclusion RH non évaluée.
5. `P6KpiCard` : conteneur `min-w-0`. Le débordement mobile venait du min-content de descriptions tronquées ; corrigé à la primitive, sans CSS Projet local.
6. Revue commune : compteur qualifié **KO critiques dans la checklist**. Pour CLOSURE, réserves Exigences/Actions/NC et RETEX explicitement séparées. Décision historisée affichée distinctement de la recommandation, lecture seule expliquée ; score/snapshot/décision non réécrits.

Une mauvaise utilisation de `P6PropertyGrid` (children au lieu de `items`) a été introduite pendant ce delta puis corrigée ; une redondance `query.error?.message` après garde a été détectée par TypeScript puis corrigée. Ce ne sont pas des dettes legacy. Écran Finance rechargé et contrôlé après correction.

## Preuves nouvelles, sans rejouer le scénario

| Parcours | Résultat confirmé |
|---|---|
| Cockpit → réserve ACT9 | Drawer canonique, source RISK-2026-000001, Marc,26/02/2027, critique ouverte, preuve absente |
| Cockpit → E1 → Modifier | Partielle, source AVV figée, évaluation séparée, liens L2/D2/contrôle croisé, preuve QA ≠ industrielle |
| Finance Projet | Forecast CA120000€, coût84000€, marge36000€/30%, plan120000€, enregistré facturé/coût0 ; marge réelle/CPI/SPI/écarts non calculables |
| Ressources Projet | WBS800h = staffing800h, capacité1155h, disponible355h, surcharge hebdomadaire0, neuf affectations ; consommé non renseigné |
| Compétences | Sophie3 déclaré QA ; Marc/Élise sous accès restreint, pas de niveau0 ni d'absence d'évaluation déduite |
| Risque R1 | Menace/Technique/Sous surveillance/Atténuer, brut6/16, résiduel non évalué, deux actions dans le même registre |
| NC | Clôturée,8/8, D4 branches occurrence/non-détection, D6 preuve/date/vérificateur/efficacité QA ; trois actions canoniques et motif disabled explicite |
| Jalon D2 | UPDATE gouverné, ancienne date et forecast conservés, Save actif après saisie, dirty confirmation puis abandon de la saisie temporaire |
| Livrable D2 | UPDATE préparation ouvert ; transmission et acceptation protégées avec motif/parcours explicite |
| CREATE Livrable | Formulaire complet ouvert, Save incomplet interdit, Annuler intact sans dirty guard indu, aucun objet créé |
| Home → revue | ACT9 critique avant échéance ; lien de revue ouvre exactement `aa423aa2-4966-433c-a536-7b20bf02782a` |
| Revue de clôture | Décision enregistrée NOGO, recommandation NOGO24%,12/12 réponses ; réalisé/satisfaction/archivage restent non démontrés |
| Aide Projet | Ouverture et contenu réels vérifiés ; guide final/vidéo non générés sur un lot non stabilisé |

Aucune mutation de données métier NOVA dans cette reprise : seuls des champs de formulaire temporaires ont été saisis puis explicitement abandonnés. Historique, baseline, réserves et RETEX conservés.

## Responsive / visuel ciblé

Chrome est zoomé à90% ; les dimensions de l'override ont été calibrées puis **mesurées dans le DOM**, pas supposées :

| CSS viewport mesuré | Client / scroll racine après correctif | Portée |
|---|---|---|
|390×844|373 /373|Projet Qualité ; débordement KPI corrigé, tables dans leurs scrolls |
|768×1024|751 /751|Projet ; grille sans débordement global |
|1024×768|1007 /1007|Finance et grille en light |
|1440×900|1423 /1423|Home en dark, revue en drawer |

L'écart17px correspond à la scrollbar. NC/D4 contrôlée en dark ; listes, arbre, footer et table visibles. Home sombre conserve composition opérationnelle et identité officielle. Finance light/dark capturée. **Ce contrôle ciblé ne certifie pas toutes les routes ni toutes les combinaisons de viewport.** Les captures peuvent inclure des zones hors rendu du cadre Chrome ; seule la portion effectivement visible est utilisée comme preuve visuelle.

Captures locales : `C:/Users/moham/OneDrive/Documents/ChatGPT/P6ONE SaaS V18 — CANONICAL PLATFORM REFOUNDATION 2/qa-20261014/` : ACT9 light, Finance valeurs light/dark, NC D4 dark/mobile, Projet mobile dark, dirty guard Jalon, Home dark et clôture gouvernée dark. Une capture nommée risque a été prise avant chargement complet : **non utilisée pour certifier son état final**, confirmé ensuite par lecture DOM.

## Validation et dette

- Nouveaux tests `evm-variance.test.ts` : **4/4 PASS** (`2522c3`), sans replay des21 acquis.
- ESLint ciblé huit fichiers, TypeScript et `git diff --check` : **PASS** (`96082d`/`867b48`), après correction du défaut de type détecté à la première passe.
- SQL acquis conservé ; aucun nouveau SQL ni changement de schéma dans cette reprise.
- BUILD final : **NOT_RUN**, recette exhaustive non terminée ; aucun build PASS recyclé ni freeze annoncé.
- Revue React : hooks avant retours conditionnels, aucune requête dans render, même cache/RLS, formulaires et primitives réutilisés, changement de sélection sans mutation métier.

Obligations V1 restantes : matrice complète champ-par-champ/CREATE/UPDATE/SAVE et statuts, configuration sous profils autorisés, sources Audit/CAPA/Documents, compatibilités `project_clients`, branches post-mortem structurelles, recette exhaustive et build final. Elles ne sont pas silencieusement déclassées en V1.1. Matrices d'intégration et formulaires mises à jour mais EN COURS.

## États de progression (pas verdict final)

```text
QA_NORMAL_ACCESS = PASS
QA_BROWSER_RECIPE = NOT_VERIFIED (exhaustif ; parcours ciblés ci-dessus vérifiés)
PROJECT_CLOSEOUT_REVIEW = PASS (NOGO conservé, pas projet clos)
PROJECT_CLOSEOUT_GOVERNANCE = PASS (garde acquis + rendu actuel)
PROJECT_CLOSEOUT_RESERVATIONS = PASS (E1/ACT9 conservées)
PROJECT_RETEX = PASS (acquis VALIDATED_QA, non recréé)
NON_CALCULABLE_HANDLING = PASS (delta EVM vérifié)
PROJECT_RESOURCE_CANONICAL_PROJECTION = PASS
PROJECT_WORKLOAD = PASS
PROJECT_CAPACITY = PASS
PROJECT_AVAILABILITY = PASS
PROJECT_FINANCE_PROJECTION = PASS
PROJECT_MARGIN = PASS (prévisionnelle ; réelle non calculable)
REAL_VS_FORECAST_SEPARATION = PASS
HOME_OPERATIONAL_PROJECTION = PASS (NOGO et ACT9)
FORM_FIELD_COVERAGE = NOT_VERIFIED
STATUS_EDITABILITY = NOT_VERIFIED (global)
CANONICAL_DATA_MODEL = NOT_VERIFIED (certification globale)
ZERO_PARALLEL_MASTER = NOT_VERIFIED
ZERO_MANUAL_REENTRY = NOT_VERIFIED
CODEX_VISUAL_QA_EXHAUSTIVE = NOT_VERIFIED
CODEX_BUSINESS_QA_EXHAUSTIVE = NOT_VERIFIED
E2E_CLIENT_TO_PROJECT_CLOSE = FAIL (clôture non autorisée ; pas défaut maquillé)
LINT = PASS (ciblé)
TYPECHECK = PASS
BUILD = NOT_RUN
GIT_DIFF_CHECK = PASS
REMOTE_MUTATION = NONE
FREEZE = NO
```

NOT_VERIFIED indique une preuve encore à compléter, pas un FAIL produit observé. Les autres acquis du checkpoint restent acquis et ne sont pas réexécutés ou recertifiés globalement ici.

## Blocage métier réel à la clôture complète

E1 industrielle non conforme intégralement, ACT9 critique ouverte sans preuve/validation, temps et coûts consommés absents, facturation réelle absente, satisfaction non mesurée et archivage final non exécuté. Le RETEX QA validé ne les lève pas. Aucun agent ne peut créer ces faits industriels ou signer leur conformité à la place des responsables.

Reprendre les vérifications V1 encore ouvertes sans toucher à ces données, puis fournir/traiter les preuves autorisées avant nouvelle revue. Ne pas réécrire le NOGO existant, baseline V1 ou sources approuvées. Aucun autre module complet et aucune production à ouvrir.
