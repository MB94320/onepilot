# Suite historique v17-phase3-3-7 — qualification du20/10/2026

Exécution réelle `f6a6cb`, rapport original conservé :
`workspace/qa-20261014/legacy-v17-7-review-20261020.tap`.
**19tests,10PASS,9FAIL.** Pas de PASS global attribué à cette suite.
Aucun produit, droit ou test n'a été changé pour en faire disparaître les échecs.

Les dix tests fonctionnels encore applicables passent :calcul planning et absence,
filtrageAND, statuts/priorités, formulaire compétences et scope, historique Finance,
génération réellePDF et intégrité numérique. Les neuf échecs portent sur des
assertions de texte d'implémentation désormais remplacée, pas des résultats de calcul.
Ils ne sont pas étiquetés collectivement «préexistantsHEAD» sans preuve.

| Test en échec | Classification | Contrat actuel / raison de ne pas rétablir l'ancien code |
| --- | --- | --- |
|4 Overview canonical filter / dataset | Ancien contrat obsolète | Overview utilise P6DataTable et ses filtres/export sur le périmètre visible ; plus de copie locale `data={tableRows}` et import GoldenColumnFilter obligatoire |
|5 menus native fullscreen portal | Comportement volontairement remplacé | APP_EXPANDED et `p6OverlayPortalRoot` partagés, drawers imbriqués ; ne pas restaurer un fullscreen système ou un z-index littéral500 |
|6 Portfolio original creation / permission | Ancien contrat obsolète | Formulaire riche conservé ; CTA/branche réorganisés et Save reste `canSave={canManage}` avec refus serveur. Ne pas restaurer une expression JSX particulière |
|8 Portfolio toolbar/count | Ancien contrat obsolète | Nombre/toolbar/action bar désormais P6DataTable, pas `counter={canonicalRows.length}` sur GoldenBlock |
|9 generic detail export filtered/count | Ancien contrat obsolète + sécurité renforcée | Table commune reçoit les lignes filtrées ; canExport est explicite ; Exigences/Affectations et historique sont volontairement sans extraction |
|10 three competency tables exportable | Comportement volontairement remplacé | Staffing et historique canoniques sans export implicite ; registre compétences distinct avant radar. Le libellé Équipe et plan de charge a été remplacé |
|11 five quality tables exportable | Ancien contrat obsolète | Audit/Quality Target est un workspace canonique séparé ; la matrice risque supporte désormais sa barre d'actions. Exiger les cinq anciens titres contredit cette composition |
|14 WBS canonical table internals | Ancien contrat obsolète | P6DataTable délègue GoldenTable, filtres et barre commune ; pas d'import direct de tous ces éléments dans ProjectWbsBoard |
|16 aggregate PDF scope | Hors périmètre actuel / architecture remplacée | Pas d'agrégateur général actif exposant tous les scopes ; exports par surface autorisée. Ne pas recréer une extraction de tables explicitement interdites |

Les contrats de remplacement sont couverts par les suites business-completion,
v18-lot2/shared-surfaces et v17-phase3-3-9 :303PASS dans la passe précédente.
Cela ne remplace pas les preuves Chrome ni une autorisation d'export dédiée.
La suite historique reste inchangée et FAIL ; sa modernisation n'est pas utilisée
comme prétexte pour réintroduire un ancien modèle ou modifier les droits.

Vraie régression démontrée par ces neuf assertions :aucune à ce point.
Toute nouvelle défaillance fonctionnelle ou visuelle demeure à corriger normalement.
