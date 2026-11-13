# P6ONE — Design Rules

Checkpoint normatif du 09/10/2026 : voir `P6ONE_CANONICAL_UI_BASELINE_V1.md` (contrat préparé, **PROPOSED_NOT_FROZEN**) et `P6ONE_CANONICAL_FREEZE_REPORT_20261009.md`. Les anciens PASS visuels ne certifient pas les deltas de cette reprise. Le verrouillage officiel attend la couverture visuelle complète ; gates techniques PASS ne signifient pas acceptation produit.

Ce fichier est le point d’entrée court des règles de design. Les sources normatives sont :

1. `P6ONE_V18_DESIGN_RULES.md` pour l’historique et les règles produit consolidées ;
2. `P6ONE_GOLDEN_UI_INTERACTION_STANDARD.md` pour le formalisme Golden UI & Interaction transverse ;
3. `P6ONE_V18_GOLDEN_UI_IMPLEMENTATION_MATRIX.md` pour l’état d’adoption et le réemploi futur.

Admin, Commerce et Projets sont les références implémentées. Ressources, RH, Compétences, Qualité, Risques, Finance, Documents, Pilotage et P6ONE AI doivent réutiliser les mêmes primitives, formatters, interactions, états, règles d’accessibilité et comportements responsive/fullscreen. Aucun module ne crée une variante locale concurrente sans évolution documentée de la primitive commune.

Les invariants de sécurité, de versioning, de persistance et de source canonique restent définis par leurs contrats métier ; le design system ne les contourne jamais.
