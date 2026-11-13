# Matrice visuelle — delta du 10/10/2026

Cette matrice complète celle du 09/10 ; elle conserve les captures valides ultérieures sans rejouer l'inventaire. PASS est limité au point réellement observé. REUSE ne signifie pas un PASS module exhaustif. NOT_VERIFIED reste bloquant pour la déclaration de freeze.

| PAGE | TYPOGRAPHY | BUTTONS | CARDS/KPI/WIDGETS | TABLES | FILTERS | FORMS/DRAWERS | CHARTS | SURFACE | DARK | LIGHT | RESPONSIVE |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Admin référence | REUSE | REUSE | REUSE/N/A | REUSE 600/400 | REUSE | REUSE | N/A | REUSE | REUSE | REUSE | Couverture antérieure |
| Commerce Cockpit/Tiers/Opportunités/Prévisions | REUSE | REUSE | REUSE | REUSE | REUSE | REUSE, save NOT_VERIFIED | REUSE | REUSE | REUSE | REUSE | Couverture antérieure, pas PASS exhaustif ajouté |
| Offres / devis | PASS DOM contexte | PASS Nouveau devis | REUSE | REUSE | REUSE | DOM PASS type/devis ; capture finale NOT_VERIFIED | N/A | REUSE | Capture costing PASS | Capture formulaire NOT_VERIFIED | NOT_VERIFIED delta |
| Commandes / contrats | PASS visible | PASS contexte | N/A | REUSE | REUSE | PASS drawer dark, types Commande/Contrat ; save NOT_VERIFIED | N/A | PASS visible | PASS capture | REUSE liste | NOT_VERIFIED delta |
| Import commun | PASS labels étapes | PASS ouverture chooser | N/A | Aperçu NOT_VERIFIED | Mapping NOT_VERIFIED | Lecture fichier bloquée extension ; aucune confirmation distante | N/A | DOM observé | Capture manquante | NOT_VERIFIED | NOT_VERIFIED |
| Projet création | PASS mobile labels | PASS garde inchangée | N/A | N/A | N/A | Mobile PASS ; desktop span implicite corrigé, RETEST_REQUIRED | N/A | Mobile PASS | NOT_VERIFIED final | Mobile PASS | Desktop/tablette à revoir |
| Projet Timeline | PASS visible | REUSE | PASS densité compacte | N/A | REUSE | N/A | Axe/flèche dark PASS ; multi-objet contrat source seulement | PASS visible | PASS avant dernier alignement | Capture header disponible | NOT_VERIFIED dernier delta |
| Projet Gantt/WBS/planning | REUSE | REUSE | REUSE | REUSE | REUSE | Selon droits | REUSE | REUSE | Captures corrigées disponibles | Captures corrigées disponibles | Captures tablette/mobile disponibles |
| Projet Performance / matrices / exécution | REUSE | REUSE | REUSE | REUSE | REUSE | Save non exécuté | REUSE | REUSE | REUSE matrices | REUSE matrices | REUSE tablette |
| Projet détail / 360 Finance | REUSE | REUSE | REUSE | REUSE | REUSE | Selon droits | Axes thème dernier delta NOT_VERIFIED | REUSE | REUSE landscape | REUSE landscape | REUSE landscape, couverture restante à terminer |
| Projet360 Compétences | REUSE | Lien matrice entitlement contrat PASS | Empty réel REUSE | REUSE 600/400 | REUSE | Nouvelle explication/lien NOT_VERIFIED Chrome | Radar vide REUSE | REUSE | REUSE drawer | REUSE drawer | REUSE mobile grille, annotation à retester |
| Projet360 Qualité AVV/Delivery | REUSE | REUSE | REUSE | REUSE | REUSE | Selon droits | Géométrie desktop conservée, scroll mobile REUSE | REUSE | Mobile REUSE valide | Desktop REUSE | Mobile scroll clavier REUSE |
| Projet360 historique/access | REUSE | REUSE | Empty réel REUSE | Empty REUSE | REUSE | N/A sans ligne | N/A | REUSE | REUSE chargé | REUSE chargé | REUSE landscape |
| Home | REUSE | REUSE | REUSE composition 2:1/identité officielle | N/A | N/A | N/A | N/A | REUSE | REUSE desktop | REUSE desktop/tablette/mobile | Topbar mobile corrigée REUSE |
| Choroplèthe France/USA | REUSE | REUSE | N/A | N/A | REUSE | N/A | REUSE régions/local assets, aucune propagation parent | REUSE | REUSE | Couverture antérieure | Couverture antérieure |

## Routes de reprise, sans nouveau dataset

Tenant `/asteria-industries`, projet existant `c2900000-0000-4000-8000-000000000001`.

Commerce : `/commerce`, `/commerce/tiers`, `/commerce/workflow`, `/avant-vente`, `/commandes`, `/commerce/previsions` et leurs sélecteurs locaux. Projet : `/projects`, `/projects/overview`, `/projects/workflow`, `/projects/gantt`, `/projects/timeline`, `/projects/performance`, `/projects/actions`. Détail/360 : `/projects/<id>`, sections cockpit/WBS/planning/team/quality/finance/access et aliases source déjà inventoriés. Home `/dashboard`, Admin `/admin/utilisateurs`. Les aliases ne multiplient pas les scénarios d'une même primitive.

## Captures actuelles retenues

`qa10-order-form-dark.jpg`, `qa10-costing-access-dark-clip.jpg`, `qa10-project-create-mobile-light.jpg`, `qa10-timeline-dark.jpg` sont preuves des points observés, pas des workflows enregistrés. `qa10-project-create-desktop-light.jpg` est AVANT le dernier correctif de span, à conserver seulement comme preuve du défaut. `qa10-timeline-desktop-light.jpg` montre le header/haut de carte, pas l'axe complet. Les captures refusées, mal nommées ou tronquées ne certifient rien.

CODEX_VISUAL_QA_EXHAUSTIVE = NOT_COMPLETE

P6ONE_CANONICAL_UI_BASELINE_V1 = NOT_FROZEN
