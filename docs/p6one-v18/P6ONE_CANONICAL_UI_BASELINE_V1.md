# P6ONE_CANONICAL_UI_BASELINE_V1

09/10/2026 — `PROPOSED_NOT_FROZEN`. Ce contrat décrit les primitives réellement raccordées. Il ne remplace pas le verdict d’acceptation et ne constitue pas un PASS officiel. Le verrouillage reste conditionné à la QA visuelle complète documentée dans `P6ONE_CANONICAL_FREEZE_REPORT_20261009.md`.

## Référence et périmètre

Checkpoint complémentaire du 10/10/2026 : `P6ONE_CANONICAL_FREEZE_REPORT_20261010.md` et matrice associée. Les acquis ultérieurs du 09/10 sont conservés ; la nouvelle reprise n'est pas une certification exhaustive. Baseline toujours `PROPOSED_NOT_FROZEN`.

Admin mesuré est la référence principale ; Commerce corrigé est la référence secondaire. Commerce, Projet, détail/360 et Accueil consomment les mêmes primitives. Les adaptateurs de compatibilité délèguent au canonique ; ils ne sont pas autorisés à posséder leur propre style. Les capacités métier, permissions, calculs, snapshots et API restent inchangés.

| Famille | Canonique réel | Contrat de réemploi |
|---|---|---|
| Typographie | `src/lib/p6-ui/typography.ts` | Police commune ; titres 600 ; corps et données 400 ; pas de graisse locale lourde |
| Page / header | `P6PageShell`, `P6PageHeader` → `GoldenHeader` | Même ordre, alignement, contexte, titre, actions et Aide |
| Boutons | `P6Button`, classes Golden partagées | Hiérarchie primaire/secondaire/danger/icône ; Exporter vert compact commun, pas de CTA PDF générique |
| Aide | `P6HelpAction`, contenu PageHelp, `GoldenDrawer` | Une implémentation visuelle ; icône facultative dans les sections, aucune erreur React quand elle est absente |
| Sous-vues | `P6WorkflowSelector`, `P6ViewSwitcher` | Workflow pour alternatives métier ; switch pour représentations du même dataset ; tabs contextuels seulement |
| Cards / widgets | `P6EntityCard`, `P6SectionCard`, `GoldenBlock`, `P6PropertyGrid` | Surfaces sobres, contenu structuré ; pas de double encadrement gratuit |
| KPI | `P6KpiCard` | Compacts, quatre principaux par ligne ; label/valeur/unité/contexte, pas un widget déguisé |
| Tables | `P6DataTable` / moteur `GoldenTable` | TH 600, TD 400 ; header, filtres, actions, sélection et hover communs ; scroll contenu dans le dataset |
| Grilles spécialisées | `GoldenSpecializedGrid`, `golden.css` | Exception métier pour matrices/grilles éditables ; mêmes tokens et rôles de table, y compris dans les portails de drawers |
| Filtres / recherche | `GoldenFilterPanel` / `GoldenFilterBlock`, `P6SearchField` | Panneau rétractable ; recherche dataset dans la zone data ; périmètre transverse séparé seulement si sa fonction diffère |
| Forms | `GoldenForms`, `P6BusinessForm`, `P6DateInput` | Sections, labels, unités, validation, footer Annuler/Enregistrer ; droits et versioning existants, dirty guard commun |
| Drawers | `GoldenDrawer` | À droite, header/body/footer, overlay, scroll interne et fermeture commune ; largeur justifiée par le contenu métier |
| Charts | `P6ChartCard`, `chartStyle.ts`, `P6ChartFormatting` | Même série = même couleur ; axes/unités/tooltip ; composants analytiques utiles conservés |
| Diagrammes | Tokens `p6DiagramTones` et rôles `diagramLabel/Metadata/Value` | AVV/Delivery conserve ses 22 segments, liens et seuils ; pas de gros fonds décoratifs locaux |
| Dates / unités | `formatters.ts` | FR jj/mm/aaaa ; EN/ES aaaa/mm/jj ; nombres numériques inchangés, unités visibles, absence distincte de zéro |
| Badges / empty | `P6SemanticBadge`, `P6BusinessBadge`, `P6EmptyState` | Sens et libellé, pas couleur seule ; état vide sans bloc blanc legacy en dark |
| Fullscreen / export / copie | `P6FullscreenSurface`, `ProjectVisualActions`, `DataExportMenu` | Garder les moteurs validés, agrandir le contenu utile ; ne pas dupliquer leur logique |
| Géographie | `P6WorldChoropleth`, assets locaux admin1 | Monde/continent → pays ; pays → régions/états ; aucune distribution de valeur nationale dans les enfants |

## Surfaces et responsive

Les couleurs de surface et de table viennent des variables P6, non du module. Pas de gros bandeau noir ni de rectangle dans rectangle sans nécessité métier. Dark/light utilisent le même gabarit. Les seuils 390×844, 768×1024, 1024×768 et 1440×900 servent à la QA ; l’absence de débordement DOM ne suffit pas à une acceptation visuelle de toutes les routes.

## Composition Accueil conservée

Point d’entrée opérationnel, pas Pilotage. Composition 2:1 sur écran large, empilement sur petit écran. À traiter, récents réels, historique, alertes, réunions disponibles et jalons/échéances restent issus des sources autorisées. Aucune réunion, tâche, échéance ou alerte n’est inventée.

`BrandWelcomeAccent` utilise seulement les wallpapers light/dark et le logo officiels existants. Une seule présence compacte dans la zone de bienvenue. Les headers partagent des accents facultatifs centralisés : attention pour À traiter, primaire pour Reprendre, danger selon criticité pour Alertes, neutre pour Historique, information pour réunions/jalons. Les autres modules ne reçoivent pas ces teintes par défaut.

## Adoption future obligatoire après verrouillage

Ressources, RH, Compétences, Qualité, Risques, Finance, Documents, Pilotage et P6ONE AI devront consommer ce contrat et ces primitives. Aucune nouvelle variante locale sans justification métier documentée et évolution du composant commun. Aucun de ces modules n’est lancé par ce lot.

## Condition de freeze

QA de toutes les routes/familles applicables, light/dark et responsive terminée ; zéro écart visuel restant démontré ; gates techniques verts. Une session Chrome interrompue, un état vide ou un test de source ne prouvent pas les cas non observés. Tant que cette condition manque : `P6ONE_CANONICAL_UI_BASELINE_V1 = NOT_FROZEN`.
