# P6ONE SaaS V18 — Color Registry et badges métier

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

Source : ColorRegistry + PlanVisualRegistry + BadgeConceptRegistry dans semantics.ts. P6StatusBadge/P6KpiCard réutilisent la même palette ; P6BusinessBadge représente un concept ou une mesure, PAS un nouveau lifecycle.

| Sémantique | Light/Dark | Usage |
|---|---|---|
| info | bleu | information, licences souscrites, lancement |
| success | vert | actif, utilisé, compte rattaché, capacité incluse |
| warning | ambre | attente, réservé, risque, IA prévue |
| danger | rouge | refus/critique/retard selon seuil validé |
| neutral | neutre | inconnu, archivé, disponibilité numérique non jugée |

Licences souscrites inconnues = Contrat non renseigné ; pas plafond technique vendu. Used/reserved/available affichent la mesure réelle. Garantie s’affiche seulement si le catalogue/version la définit. IA prévue n’est pas IA exécutée. Ressource sans compte/Compte rattaché sont des états de lien, pas statut Auth.

Offres : Solo bleu, Pro indigo recommandé, Business360 émeraude premium, Enterprise graphite/exécutif. Accent contrôlé sur cartes et colonnes via hook headerClassName/cellClassName, pas couleur arbitraire par page. Les tokens p6-offer-* existent light/dark. Header/borders/hover/actions/fullscreen restent les tokens GoldenLOT2 ; overlay de teinte subtil, jamais hoverblanc.

KPI couleur dérivée policy/thresholds et couverture, pas valeur automatique ni décoration commerciale. Selected/hover/focus restent distincts.

