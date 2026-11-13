# Projet — refondation visuelle

08/10/2026 — `PROJECT_REFOUNDATION = IN_PROGRESS`. Les capacités métier ne sont pas retirées pour obtenir un rendu plus simple.

## Implémentation ciblée conservée

Listes plates raccordées à P6DataTable, cards projet via P6EntityCard/PropertyGrid, statut/priorité via badges canoniques, information neutre P6Info, charts via P6ChartCard, footer et dirty guard partagés. Formulaire Projet resserré en deux colonnes ; dates entity/task/planning via P6DateInput ; permissions de sauvegarde et champs read-only conservés.

Portefeuille, cockpit, actions, RAID, livrables, équipe, compétences, qualité, finance, performance, documents, planning/WBS, Gantt, PERT et chemin critique restent dans le périmètre de présentation, sans changement du métier validé.

## Écarts ouverts identifiés

1. `ProjectManagementPage` : ancien conteneur GoldenControlRow autour du WorkflowSelector ; supprimer le double cadre dans la migration canonique.
2. `ProjectAnalyticsPanel` et autres graphs : la palette centrale existe mais des couleurs de séries locales subsistent. Raccorder la métrique et conserver axes/unités/légende/tooltip.
3. Formulaires génériques : certaines taxonomies restent texte libre ; sélectionner uniquement à partir d'options canonique réellement existantes, sans inventer un modèle.
4. Certains filtres date natifs et styles de champs Projet ne sont pas encore raccordés au contrat formulaire complet.
5. Revue des surfaces complexes : leurs grilles métier ne doivent pas être supprimées au prétexte de tableau commun. Justifier la différence métier et utiliser le même cadre/actions/fullscreen.

## Preuve et condition de clôture

26/26 tests ciblés de contrats/formatters/agrégation/conformité réussis après réparation des marqueurs de badges fullscreen. Aucune capture comparative finale Projet/Admin/Commerce après les derniers deltas : `PRODUCT_VISUAL_ACCEPTANCE` non acquis.

Restent : comparer header/help/KPI/filter/toolbar/table/card/badge/form/chart/workflow/actions à 1440×900, puis 768×1024 et 390×844, light/dark ; exécuter search/filter/view/copy/export/fullscreen/Escape/focus et fermeture dirty sans sauvegarde distante. Le compteur legacy ne peut pas être déclaré zéro.
