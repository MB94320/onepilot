# P6ONE — standard UI canonique

Actualisation du 09/10/2026 : contrat [P6ONE_CANONICAL_UI_BASELINE_V1](P6ONE_CANONICAL_UI_BASELINE_V1.md), `PROPOSED_NOT_FROZEN` ; couverture réelle dans [matrice de reprise](P6ONE_CANONICAL_FREEZE_VISUAL_MATRIX_20261009.md). Les paragraphes du checkpoint ci-dessous restent historiques. Les correctifs acquis ne sont pas rejoués ; seules les preuves manquantes restent à fermer.

Checkpoint du 08/10/2026. Exécution locale uniquement. Statut : `IN_PROGRESS` ; ce document décrit le contrat appliqué et les écarts encore ouverts, pas une acceptation visuelle finale. Admin reste la baseline ; Commerce ne devient baseline secondaire définitive qu'après sa revue complète.

## Réemploi obligatoire

Une fonction commune utilise une implémentation commune. Les noms réels du code priment sur les noms conceptuels du prompt. Un adaptateur legacy peut conserver son interface, jamais un style parallèle. Aucun changement de permission, de workflow métier, de snapshot approuvé ou de source de vérité n'est autorisé par ce chantier UI.

| Besoin | Implémentation canonique actuelle | Contrat |
|---|---|---|
| Page / header | `P6PageShell`, `P6PageHeader` / `GoldenHeader` | Contexte, titre, description, actions, Aide ; même hiérarchie et espacement |
| Action principale imbriquée | `P6PageActions` | Portail vers le header ; état de l'éditeur conservé localement |
| Aide | `P6HelpAction`, drawer partagé | Un bouton en haut à droite ; ouverture, Escape, retour du focus |
| Sous-processus exclusifs | `P6WorkflowSelector` | Même gabarit ; aucune rangée de pills locale |
| Dimensions du même objet | tabs Golden | Tabs contextuels 360 ; pas une navigation de modules |
| KPI | `P6KpiCard` | Quatre principaux maximum par ligne ; unité, absence de donnée explicite |
| Périmètre | `P6FilterPanel` / `GoldenFilterBlock` | Filtres transverses, sans doublon avec la recherche du dataset |
| Dataset | `P6DataTable`, `P6TableToolbar`, `P6SearchField` | Recherche dans la zone data, compteur, tri, filtres colonne, actions |
| Vues | `P6ViewSwitcher`, adaptateur `P6ViewToggle` | Même taille et sélection ; Tableau / Cartes / Kanban seulement si implémentés |
| Cards | `P6EntityCard`, `P6PropertyGrid` | Conteneur neutre, référence, titre, état, métadonnées, action explicite |
| État fermé | `P6SemanticBadge`, `P6RecordStatusBadge`, `P6OpportunityStageBadge` | Libellé localisé + couleur sémantique, jamais couleur seule |
| Actions | `ActionMenu` canonique / `P6ActionMenu` | 0 : rien ; 1 : directe ; 2+ : menu ; droits inchangés |
| Graphiques | `P6ChartCard` | Titre, axes, unités, légende, tooltip, copie/export et fullscreen utiles |
| Carte | `P6WorldChoropleth` | Codes ISO, viewport lié au scope ; donnée régionale explicite |
| Dépliant | `P6Accordion` | Contenu secondaire seulement ; contenu principal conservé |
| Drawer | `GoldenDrawer` via primitives P6 | À droite, overlay, focus trap, Escape, scroll interne, footer sticky |
| Formulaire | `P6BusinessForm`, sections Golden, `P6FormFooter` | Contexte, sections, champs, calculs, erreurs, Annuler / Enregistrer |
| Date | `P6DateInput`, formatters `p6-ui` | ISO interne inchangé ; saisie/calendrier et affichage localisés |
| Fullscreen | `P6FullscreenSurface`, actions visuelles partagées | Agrandir le contenu et non uniquement son cadre |

## Format, couleur, interaction

- Dates : FR `jj/mm/aaaa`, EN/ES `aaaa/mm/jj`. Pas de valeur arbitraire ; date invalide non émise. Le passage de la locale active à tous les consommateurs reste à vérifier.
- Nombres, devises et unités : formatters `src/lib/p6-ui/formatters.ts`. Stockage numérique inchangé ; valeur calculée visuellement distincte de la saisie. Unité issue de la source, jamais une devise devinée.
- Palette : indigo structure/sélection, sky information/prévision, emerald positif, amber attention, rose critique, slate neutre. `p6ChartSeries`, `p6ChartColors`, `p6ChartMetrics` dans `chartStyle.ts` portent le contrat graphique.
- Toolbar : dataset/compteur/recherche à gauche ; Exporter, Copier, Agrandir, vues à droite. Les contrôles sont présents uniquement lorsqu'ils ont une capacité réelle.
- Vue détail et édition distinctes. Draft modifiable selon droits ; publié/approuvé : révision ou version selon le métier existant. Aucun écrasement d'un snapshot validé.
- Dirty guard : fermeture du drawer, Escape, annulation, liens et déchargement protégés. La navigation SPA par bouton ou historique nécessite encore une preuve ciblée.
- Contrat absolu : `VISIBLE_BUT_INERT = 0`, non déclaré atteint tant que le scan interactif n'est pas fini.

## Géographie

Le national n'est jamais distribué artificiellement entre régions. Agrégation France sur code région réellement fourni ; villes non inférées ; manquant distinct de zéro. Les autres pays sans géométrie régionale prise en charge affichent explicitement cette limite. Le gradient quantitatif et la légende sont dynamiques, sans plage inventée sur un scope vide.

## Limites à fermer avant verrouillage

Voir [matrice composants](P6ONE_UI_COMPONENT_MATRIX.md), [legacy](P6ONE_UI_LEGACY_REMOVAL_MATRIX.md) et [acceptation](P6ONE_VISUAL_ACCEPTANCE_REPORT.md). Restent notamment : usages locaux de couleurs de graphiques, formulaire/taxonomie et filtres date Projet, conteneur workflow Projet, neutralité du filtre partagé, preuve copier/export/dirty guard et comparaison visuelle multi-modules.

Après véritable PASS, Ressources, RH, Compétences, Qualité, Risques, Finance, Documents, Pilotage et P6ONE AI devront consommer ces primitives. Ces modules ne sont pas implémentés dans ce package.
