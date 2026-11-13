# P6ONE — Golden UI & Interaction Standard

Reprise du 09/10/2026 : le contrat détaillé courant est `P6ONE_CANONICAL_UI_BASELINE_V1.md`, statut `PROPOSED_NOT_FROZEN`. Header, table (600/400), aide, grilles portées, surfaces et composition Home sont définis par les primitives communes. Le rapport `P6ONE_CANONICAL_FREEZE_REPORT_20261009.md` distingue les preuves actuelles, réutilisées et manquantes. Ne pas assimiler cette version historique à un freeze officiel.

Version 1.0 — 2026-10-08. Référence transverse pour Admin, Commerce, Projets et les modules futurs.

## 1. Anatomie canonique

1. `P6PageHeader` : contexte, titre, description ; Aide et action primaire à droite.
2. Maximum quatre KPI primaires ; les autres mesures vont dans analyse/détail.
3. `P6WorkflowSelector` pour changer de sous-processus métier.
4. Toolbar Golden : résultat, recherche, périmètre/filtres, vue, export, copie, fullscreen.
5. Surface métier principale : table, cards, Kanban, carte, planning ou graphique.
6. Analyse secondaire, alertes, historique et objets liés selon le contexte.

Les tabs servent uniquement aux dimensions proches du même objet. `P6ViewSwitcher` sert uniquement aux représentations du même dataset.

## 2. Dates, nombres et unités

Les données restent numériques et les dates restent dans leur format DB. Toute présentation passe par `src/lib/p6-ui/formatters.ts`.

- FR : `08/10/2026` ; EN/ES : `2026/10/08`.
- Unités obligatoires : `%`, `€`, `€/h`, `€/j`, `h`, `j`, `mois`, `M€`, `unités`.
- Métadonnée minimale d’une métrique : `value`, `unit`, `precision`, `locale`, `currency` si nécessaire.
- Source absente : `Non renseigné` ou `Non disponible`, jamais `0` inventé.

## 3. Palette sémantique

- Indigo : structure, sélection, primaire.
- Sky : information, prévision, analyse.
- Emerald : positif, validé, sain, atteint.
- Amber : attention, attente, conditionnel.
- Rose : critique, bloqué, négatif, retard.
- Slate : neutre, brouillon, secondaire.

La couleur ne porte jamais seule le statut : libellé, icône ou texte reste obligatoire.

## 4. Tables, cards, Kanban

`P6DataTable` est la table de référence : header sticky, recherche, compteur, filtres colonne, tri, export réel, copie, fullscreen, pagination et Actions en dernière colonne. Les cards utilisent les mêmes identifiants/données/actions. `P6Kanban` affiche étapes backend localisées, compteurs, accents sémantiques et état vide. Un changement d’étape n’existe que si une mutation autorisée, persistante et auditée est fournie.

Actions : zéro = rien ; une = action directe ; deux ou plus = menu trois points. Aucun item visible sans handler ou destination.

## 5. Carte mondiale

`P6WorldChoropleth` est la primitive géographique commune : monde par défaut, drill-down Monde → Continent → Pays → Région lorsque le découpage est disponible, recentrage automatique selon filtre, ISO 3166, titre, métrique, unité, période, légende, tooltip, clavier, sélection, zoom, fullscreen et export des données. Le premier découpage régional livré couvre la France avec des contours IGN/INSEE. Une mesure absente au niveau régional reste explicitement indisponible et n’est jamais dérivée du total pays. Les géométries sont embarquées ; aucune adresse n’est envoyée à un service externe.

## 6. Editabilité et versioning

- DRAFT : édition directe selon permission.
- PUBLISHED / APPROVED / VALIDATED : rouvrir, réviser ou créer une nouvelle version selon le contrat métier.
- Une version figée n’est jamais écrasée ; historique, auteur, date, motif, audit, snapshot et liens restent conservés.
- `P6BusinessForm` fournit Annuler/Enregistrer, validation, erreur, état dirty, confirmation de sortie et protection `beforeunload`.
- Les recalculs économiques et la fraîcheur des Gates restent des règles backend existantes, non contournées par l’UI.

## 7. Aide, fullscreen, responsive, accessibilité

L’aide est dans la zone d’actions du header et ouvre un drawer contextualisé. Le fullscreen agrandit le contenu utile en conservant le même DOM/dataset et restaure le focus à la fermeture. Cibles : 390×844, 768×1024, 1440×900 ; clair et sombre. Minimum : clavier, focus visible, Escape, focus restore, labels/ARIA, contraste AA, reduced motion, statut non color-only.

## 8. Réemploi futur obligatoire

Ressources, RH, Compétences, Qualité, Risques, Finance, Documents, Pilotage et P6ONE AI doivent consommer ces primitives sans CSS, formatter, menu d’actions, fullscreen ou palette locale concurrente. Une variante métier ne peut changer que contenu, permissions, colonnes, métriques et transitions autorisées — jamais le moteur d’interaction commun.

Statut de réemploi : Admin, Commerce et Projets sont `IMPLEMENTED`. Les modules futurs sont `READY_TO_REUSE` lorsque la primitive est transverse, ou `FUTURE` lorsque leur contrat métier/versioning doit encore être livré. Aucun module futur ne doit recréer une variante avant d’avoir évalué la primitive commune.

## 9. Dépendances géographiques

- `world-atlas@2.0.2` : géométries Natural Earth embarquées, licence ISC.
- `world-countries@5.1.0` : référentiel pays/ISO embarqué, base distribuée sous ODbL ; la notice de licence doit être conservée dans les distributions concernées.
- `react-simple-maps@3.0.0` : rendu SVG local et navigation cartographique, licence MIT.
- `topojson-client@3.1.0` : lecture TopoJSON, licence ISC.
- Régions françaises simplifiées : source IGN/INSEE publiée par `gregoiredavid/france-geojson`, Licence Ouverte.
- Aucun appel réseau cartographique tiers n’est requis au runtime.
- Les libellés texte ne constituent jamais une clé géographique canonique : l’agrégation repose sur ISO 3166.
