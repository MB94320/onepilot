# Reprise canonique — inventaire des blocs et gate Commerce

09/10/2026. Inventaire ciblé prolongé à partir des matrices du 08/10, sans réaudit LOT6B. Une adoption dans le code n'est pas une acceptation produit. Aucune reconstruction Projet autorisée avant `COMMERCE_FINAL = PASS`.

| PAGE | SECTION | PATTERN | CURRENT_COMPONENT | CURRENT_STYLE_GENERATION | CANONICAL_COMPONENT | ACTION | STATUS |
|---|---|---|---|---|---|---|---|
| Commerce Cockpit | En-tête / aide | Header | P6PageHeader / P6HelpAction via adaptateurs | ADMIN_CANONICAL | mêmes primitives | KEEP | Recette finale requise |
| Commerce Cockpit | Indicateurs | KPI | P6KpiCard | COMMERCE_MODERN | P6KpiCard compact | KEEP | Code centralisé ; densité à vérifier |
| Commerce Cockpit | Périmètre / recherche | Filter | P6FilterBar | ADMIN_CANONICAL | GoldenFilterBlock / P6SearchField | KEEP | Recherche contextuelle pilote tous les graphiques |
| Commerce Cockpit | Sous-processus | Workflow | P6WorkflowSelector | ADMIN_CANONICAL | P6WorkflowSelector | KEEP | Synthèse / Analyses / Alertes |
| Commerce Cockpit | Analyses | Charts / table | ProjectChartPanel adapter / P6DataTable | COMMERCE_MODERN | P6ChartCard / P6DataTable | KEEP | Séries centrales ; recette requise |
| Organisations & contacts | En-tête / workflow | Header / Workflow | PageHeader / PageHelp adapters ; P6WorkflowSelector | ADMIN_CANONICAL | P6PageHeader / P6HelpAction / P6WorkflowSelector | KEEP | Pas de style parallèle dans les adaptateurs |
| Organisations & contacts | Données | Toolbar / table / cards | P6DataTable / P6EntityCard | COMMERCE_MODERN | mêmes primitives | KEEP | Pagination unifiée ; type filter partagé |
| Organisations & contacts | Création / modification | Drawer / form | GoldenDrawer / GoldenForms | COMMERCE_MODERN | GoldenDrawer / inputs / footer partagés | MIGRATE | Vérifier confirmation de fermeture et sélecteurs |
| Opportunités & AVV | En-tête / KPI / périmètre | Header / KPI / Filter | P6PageHeader / P6KpiCard / P6FilterBar | ADMIN_CANONICAL | mêmes primitives | KEEP | Preuves précédentes conservées sous analyse d'impact |
| Opportunités & AVV | Vues | Table / cards / Kanban | P6DataTable / P6EntityCard / P6Kanban | COMMERCE_MODERN | mêmes primitives | KEEP | Badges, pagination, export localisé acquis |
| Opportunités & AVV | Édition | Form / selectors | P6BusinessForm ; devise texte libre | LOCAL_VARIANT | P6CurrencySelect / P6BusinessForm | MIGRATE | Sélecteur CLDR et confirmation partagée ajoutés ; recette requise |
| Opportunités & AVV | Revues | Inputs / decision | P6GateReview / P6GateDecision avec classes locales | LOCAL_VARIANT | goldenInputClassName / P6BusinessForm | MIGRATE | Aucun changement des Gates ou permissions |
| Offres & devis | Liste / type | Toolbar / table | P6CommercialDocuments / P6DataTable | COMMERCE_MODERN | mêmes primitives | KEEP | Vérifier export dates / valeurs |
| Offres & devis | Document | Form / date | P6BusinessForm / P6DateInput | ADMIN_CANONICAL | mêmes primitives | KEEP | Ne pas sauvegarder sur le distant |
| Offres & devis | Chiffrage | Inputs / money / margin | P6CostingSheet classes et Intl locaux | LOCAL_VARIANT | goldenInputClassName / formatters P6 | MIGRATE | Calculs, publications et snapshots inchangés |
| Offres & devis | Politique / répartition | Accordion | details locaux | LOCAL_VARIANT | P6Accordion | MIGRATE | Garder les contenus et droits existants |
| Offres & devis | Conditions | Date | P6CommercialTerms date native / ISO brut | LOCAL_VARIANT | P6DateInput / formatP6Date | MIGRATE | Conserver valeur ISO du payload |
| Commandes & contrats | Liste / détail | Table / drawer | P6CommercialDocuments / GoldenDrawer | COMMERCE_MODERN | mêmes primitives | KEEP | Droit edit inchangé |
| Commandes & contrats | Lignes / rapprochement | Form / dates / money | P6OrderSheet date native / Intl local | LOCAL_VARIANT | P6DateInput / formatters P6 | MIGRATE | Variance calculée côté serveur inchangée |
| Commandes & contrats | Changement d'offre | Confirmation | window.confirm local | LOCAL_VARIANT | confirmation Golden commune | MIGRATE | Ne pas effacer les lignes sans accord explicite |
| Prévisions | KPI / cards / graphiques | KPI / cards / charts | primitives P6 / registre chartStyle | COMMERCE_MODERN | mêmes primitives | KEEP | Revue réelle palettes, unités et fullscreen requise |
| Prévisions / Cockpit | Géographie | Map | P6WorldChoropleth | COMMERCE_MODERN | P6WorldChoropleth | KEEP | France régionale et absence de données à revalider selon nouvelle demande |
| Toutes surfaces Commerce | Fermeture formulaire | Dirty guard | confirmation native distribuée | LOCAL_VARIANT | useGoldenDiscardChanges / Modal commun | MIGRATE | Refus, abandon, Escape et focus à prouver dans Chrome |
| Projets portefeuille / cockpit | Structure / données | Shell / KPI / table / card | P6 + adapters historiques | LEGACY_PROJECT | primitives Admin + Commerce final | REBUILD | DIFFÉRÉ : gate Commerce non acquis |
| Projets workflow / planning | Grilles métier | Planning / WBS / Gantt / PERT | composants spécialisés existants | LEGACY_PROJECT | contenu métier conservé dans shells canoniques | REBUILD | DIFFÉRÉ ; pas de retrait de capacité |
| Projets timeline / performance | Analyse / événements | Charts / timeline | composants spécialisés / adapters | LEGACY_PROJECT | primitives canoniques + registre séries | REBUILD | DIFFÉRÉ |
| Projet 360 | En-tête / dimensions / formulaires | Header / tabs / forms | P6 + adapters / garde legacy synchrone | LEGACY_PROJECT | primitives communes ; confirmation asynchrone | REBUILD | DIFFÉRÉ ; compatibilité de la garde préservée |
| Projet 360 | Synthèse / planning / exécution | KPI / tables / WBS / Gantt / PERT | ProjectDetailPage / composants spécialisés | LEGACY_PROJECT | reconstruction avec mêmes primitives | REBUILD | DIFFÉRÉ |
| Projet 360 | Qualité / risques / finance / documents | Données / workflow | données et composants métier existants | LEGACY_PROJECT | présentation commune ; métier inchangé | REBUILD | DIFFÉRÉ |
| Projet 360 | Performance / timeline | Charts / timeline | composants spécialisés existants | LEGACY_PROJECT | containers / actions canoniques | REBUILD | DIFFÉRÉ |

La qualification `LEGACY_PROJECT` des blocs à reconstruire exprime le verdict produit invalidé, pas l'existence d'un second moteur pour chaque import. Les noms Hr*/Project* qui délèguent déjà aux primitives canoniques doivent être vérifiés sémantiquement, pas remplacés par ressemblance ou supprimés aveuglément.

## Limites de preuve

- Sauvegarder un objet métier sur le backend distant est interdit dans cette session. L'acceptation Save/persistance exige un environnement de recette local isolé réellement disponible ; aucun mock ne pourra être présenté comme une preuve produit.
- Aucun compteur de legacy, variantes locales ou dead-controls n'est réputé nul avant revue complète des pages et familles applicables.
- Les adaptateurs Projet restent temporairement nécessaires tant que Phase B n'est pas autorisée par le gate Commerce.
