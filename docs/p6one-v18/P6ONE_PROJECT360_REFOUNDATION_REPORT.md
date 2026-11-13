# Projet 360 — refondation visuelle

08/10/2026 — `PROJECT360_REFOUNDATION = IN_PROGRESS`.

## Delta minimal, métier préservé

`ProjectDetailPage.tsx` a été modifié par hunks ciblés ; pas d'écrasement global. Header, Aide, KPI, tables, badges, cards/charts et informations de gouvernance utilisent les primitives communes. Les détails d'objets liés utilisent P6Accordion. Le cadre redondant du workflow a été retiré dans le détail.

Les liens source, informations stockées, planning, WBS, Gantt, PERT, flèches qualité, matrices, risques, livrables, finance et documents restent accessibles. Les règles de permission, Gates, snapshots et audit ne sont pas refondues.

## Formulaires

ProjectEntityForm, ProjectTaskEditDrawer et ProjectSkillRequirementsForm ont une annulation/fermeture protégée, footer partagé et conditions de sauvegarde conservées. Les champs date courants utilisent P6DateInput ; la grille compétences conserve une largeur adaptée à sa fonction métier. Les taxonomies, unités manquantes, validation visuelle, voir/modifier et propagation de locale doivent encore être vérifiées.

## Acceptance restant à produire

- Comparaison réelle avec Admin/Commerce et portefeuille Projet, pas seulement imports identiques.
- Décider sur preuve si le sélecteur 360 représente un sous-processus ou des dimensions d'objet ; ces dernières suivent les tabs Golden communs.
- Drawer à droite : largeur, overlay, scroll, footer, Escape, focus trap/restore, sélecteurs imbriqués.
- Dirty guard : annulation, fermeture, Escape, navigation ; SPA historique/boutons encore non prouvés.
- Table/card/chart badges, actions, unités, dates, copy/export et fullscreen utile des surfaces complexes.
- Light/dark et trois tailles ; aucune sauvegarde sur les données distantes pendant ce package.

Une reconnexion a permis une lecture DOM et une capture de Projet 360 : tableaux canoniques présents, courbe en S VP/VA/CR et radar présents. Écart direct confirmé : graduations de la courbe en S sans unité. Le canal a ensuite expiré après changement de viewport et s'est refermé ; Aide, focus et breakpoint n'ont pas pu être prouvés. Pas de PASS visuel ni de compteur legacy/inert égal à zéro. Les tests techniques réussis ne remplacent pas ces preuves.
