# Audit — une seule grande flèche, 18/10/2026

> SUPERSEDED — Le complément78ac00f4 impose désormais l'ancienne flèche claire
> comme géométrie officielle. Les PASS de forme ci-dessous ne certifient PAS cette
> nouvelle référence. Voir le checkpoint du19/10 ; les captures restent conservées
> comme historique, sans être réutilisées pour valider la restauration officielle.

> SUPERSEDED — Le complément78ac00f4 impose désormais l'ancienne flèche claire
> comme géométrie officielle. Les PASS de forme ci-dessous ne certifient PAS cette
> nouvelle référence. Voir le checkpoint du19/10 ; les captures restent conservées
> comme historique, sans être réutilisées pour valider la restauration officielle.

## Contrat courant

La demande « FLECHE AUDIT UNIQUE » remplace les représentations en capsules et
les trois bandes indépendantes précédentes. Elles ne constituent plus une preuve
de conformité du composant final.

`AuditSegmentedProcess` rend un seul SVG : AVV intégré à gauche, Delivery dans
son prolongement et une pointe finale à droite. Un unique contour et un unique
clip englobent les 22 étapes. `auditArrowGeometry` ne reçoit aucun mode
d'affichage. Normal et APP_EXPANDED utilisent les mêmes coordonnées, ordre et
viewBox ; seuls l'échelle disponible et les libellés détaillés changent.

Pas de changement des calculs, réponses, seuils, snapshots, droits, historique ou
datasets d'export. Les couleurs SVG utilisent le référentiel sémantique commun.
Les thèmes incomplets restent neutres, et non conformes par défaut.

## Preuves Chrome à 100 %

Viewport 1440×900, visualViewport.scale=1, devicePixelRatio≈1.

- Normal : document.scrollWidth=1440 ; SVG x=300,67 à1403,33,
  y=559,67 à883,11 ; les22 thèmes et la pointe sont entièrement visibles.
- Agrandi : mode `app`, aucun élément `:fullscreen`, clientHeight=scrollHeight=899.
- Comparaison DOM : viewBox strictement identique, liste complète des polygones
  strictement identique,22 libellés accessibles strictement identiques.
- Légende visible dans les deux modes ; noms complets et progression accessibles
  par title/ARIA. Navigation souris et clavier restent raccordées au même callback.
- Les thèmes clair et sombre ont été inspectés dans les deux modes à1440×900.
  La capture expanded-dark initiale avait été invalidée par un retour HMR au mode
  normal ; elle a été remplacée par une capture réellement agrandie, mode=app,
  dark=true,22 étapes, clientHeight=scrollHeight=899, aucun élément:fullscreen.

Captures dans le workspace `qa-20261014/` :

- audit-single-arrow-normal-light-1440-zoom100-20261018.jpg
- audit-single-arrow-expanded-light-1440-zoom100-20261018.jpg
- audit-single-arrow-normal-dark-1440-zoom100-20261018.jpg
- audit-single-arrow-expanded-dark-1440-zoom100-20261018.jpg
- audit-single-arrow-theme-navigation-1440-zoom100-20261018.jpg
- audit-single-arrow-geometry-proof-20261018.json

La navigation clavier du segment5 a produit l'URL du thème Exigences de
AUDIT-2026-000002. Après une erreur de lecture temporaire503, Réessayer puis F5
ont permis le chargement complet du thème : sélection Gestion des Exigences0/10,
objectif puis RACI puis les10 questions. Preuve navigateur et capture conservées,
aucune réponse enregistrée, aucun changement des droits ni de la QA.

1920×1080 : géométrie DOM sans débordement,22 étapes,scale1 ; la capture a échoué
par délai Chrome. Pas de PASS visuel1920 à déduire de la seule géométrie DOM.

## Verdicts de cette correction, pas du freeze global

| Contrôle | Résultat |
|---|---|
| AUDIT_ARROW_SINGLE_SHARED_GEOMETRY | PASS |
| AUDIT_ARROW_NORMAL_EQUALS_EXPANDED | PASS |
| AUDIT_ARROW_NOT_FREE_REINTERPRETATION | PASS — silhouette unique, pas de variante par mode |
| AUDIT_ARROW_AVV_DELIVERY_SINGLE_FLOW | PASS |
| AUDIT_ARROW_NOT_BLOCK_LIST | PASS |

Tests ciblés255/255 PASS. Typecheck complet PASS après suppression de l'ancienne
implémentation dupliquée ; erreur intermédiaire corrigée, non classée legacy.
Lint ciblé PASS et git diff --check PASS avant cet ajout documentaire.

Le build final, la totalité des contrôles responsive et les autres gates du lot
ne sont pas certifiés par cette correction UI.
Aucun freeze global déclaré. Aucune mutation métier QA, aucun changement RBAC,
aucun générateur modifié ; NOVA reste intacte. REMOTE_MUTATION=NONE.
