# Inventaire F5 des écrans actifs — fermeture, pas nouvelle refonte

REMOTE_MUTATION=NONE. Aucun changement Auth, rôle, grant, RLS, service ou donnée.
Les paramètres URL ne constituent jamais une autorité ; les lectures et mutations
conservent leurs contrôles existants. Aucun brouillon, motif de commande, hover,
focus ou modal n'est persisté dans cette passe.

| Surface active | Contexte pertinent | État local du delta | Preuve navigateur du delta |
|---|---|---|---|
| Commerce cockpit / Prévisions | Vue, recherche cockpit | `useWorkspaceQuery` existant | Cockpit Analyses + recherche + F5 acquis précédemment ; pas rejoué |
| Carte Commerce | Continent, pays ISO, code région | URL `geoContinent/geoCountry/geoRegion` ; noms résolus depuis référentiels, région validée après chargement | À vérifier, Chrome détaché |
| Commerce workflow / Projet workflow | Section exclusive | URL `section`, whitelist par module ; changement de section sans remonter le composant et perdre l'intention locale de préparation de revue | À vérifier |
| Offres / commandes | Type de document, recherche, filtres, tri | Type `documentKind` validé contre le périmètre autorisé de la route ; table explicitement opt-in | À vérifier |
| Tiers / contacts | Vue entité, rôle | URL existante ; recherche / filtres / représentation / tri de table raccordés | Nouveau contexte table à vérifier |
| Projet portefeuille / Timeline / Performance / Actions | Vue, projet, recherche, statut, dates, autres filtres de périmètre | Plus de branche locale pour les modes non Planning ; même mécanisme URL qu'Actions | Nouveaux modes à vérifier |
| Planning page | WBS / Gantt / Chemin critique, projet, recherche, filtres | Contrat URL acquis conservé, pas de changement de routing ni de guard | Preuves acquises non rejouées |
| Gantt interne | Échelle, regroupement tâches/projets, détails, filtre critique | URL `ganttScale/ganttView/ganttDetails/ganttCritical` ; valeurs gouvernées | À vérifier ; aucune modification du Save ou des dépendances |
| WBS représentation | WBS/tableau, filtres de colonnes | URL `wbsView/wbsFilters`, clés de colonnes déclarées seulement | À vérifier ; transaction WBS non touchée et non rejouée |
| Tables Projet / santé | Recherche, tri, représentation, filtres d'en-tête | Namespace explicite de table ; filtres historiques explicites également raccordés | À vérifier |
| Synthèse des actions par projet / Performance pilotage | Cartes/tableau | URL `actionSummaryView/performanceView` | À vérifier |
| Registre Qualité / Procédures & preuves | Périmètre existant, recherche, représentation, tri, filtres | Contexte page acquis conservé ; opt-in du contexte table complémentaire | Nouveau contexte table à vérifier |
| Quality Target synthèse multi-projets | Audit analysé | URL `qualityAudit`, sélection toujours résolue parmi les audits accessibles et le projet courant | À vérifier ; géométrie flèche et RACI inchangés |
| Admin actif `AdminWorkspace` | Section via route ; recherche / tri / filtres table | Table principale explicitement opt-in `admin-${section}` | À vérifier |

`P6DataTable` conserve le comportement local pour les tables non opt-in. Les
namespaces évitent qu'une recherche Contacts remplace une recherche Commandes.
Un `searchControl` de page reste prioritaire. Seules les clés de filtre déclarées
et leurs propres valeurs texte/min/max sont relues ; JSON malformé, propriétés
héritées et clés étrangères ignorés. Aucun changement `canCopy/canExport`.
Exigences Projet, Affectations et historique d'affectations restent sans export
ni copie d'extraction non autorisée selon l'exception de sécurité acquise.

## Exclusions vérifiées statiquement

- `CommerceEntityPage`, `AdministrationModulePage`, `AdminUsersPage`,
  `AdminSubscriptionsPage` et son ancien `AdminSaasControlPlane` n'ont pas de
  consommateur actif dans `src` hors leur propre chaîne historique. Ne pas les
  réactiver ou migrer aveuglément pour satisfaire une recherche `useState`.
- `P6BusinessCatalogue` est consommé par le harness de design, pas un workflow
  métier du périmètre. Ses onglets documentaires ne sont pas une navigation
  parallèle de page Projet.
- États d'édition, dialogues, sélection transitoire de ligne, pagination de lot
  serveur et préférences de densité ne deviennent pas une nouvelle persistance
  métier. La pagination serveur garde son contrat existant ; pas de nouveau fetch
  ou de pouvoir d'export déduit de l'URL.

## Qualification

Tests ciblés du delta : 32/32 PASS avant les derniers raccordements mineurs de
contexte ; couverture des champs URL, namespaces, whitelist et absence d'autorité
vérifiée. Ce document n'est pas une preuve Chrome du F5 des nouveaux raccordements.
La recette normale puis F5 représentative reste obligatoire après reconnexion.
Pas de verdict `F5_CONTEXT_PRESERVED=PASS` global ni de freeze par inspection seule.

## Complément de recette réelle — 20/21 octobre, Chrome100%

Les mentions « À vérifier » ci-dessus décrivent le point antérieur, pas un nouvel
échec. Représentants effectivement relus après F5 :

- Carte : Europe / France / Île-de-France, paramètres geoContinent/geoCountry/
  geoRegion conservés après vérification de l'URL avant reload.
- Commerce workflow : Boréal, statut Actif, tri Titre ascendant,1/3ligne conservés ;
  section Revues & checklists également restaurée.
- Portefeuille Projet : même projet, Analyses, recherche Boréal et statut Actif.
- Gantt interne : échelle Mois, vue Tâches, filtre critique conservés ; boutons
  d'échelle et chemin critique exposent maintenant aria-pressed.
- Admin utilisateurs : recherche Inès,1résultat, même route après F5.
- Registre Audit : vue Registre et recherche AUDIT-2026-000002,1résultat après F5.
- Accueil : reload depuis /dashboard garde cette page et le contexte utilisateur.

Ces résultats s'ajoutent aux preuves Planning/Projet360/Qualité acquises. Pas de
rejeu du Save WBS, des dépendances, de la numérotation, de RACI ou de la flèche.
Les variantes non parcourues sont couvertes par le mécanisme URL commun et ses
tests ; elles ne sont pas présentées comme des captures individuelles nouvelles.
