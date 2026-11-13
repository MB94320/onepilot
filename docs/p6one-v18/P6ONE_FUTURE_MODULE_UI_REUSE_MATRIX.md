# Réemploi futur du système UI P6ONE

08/10/2026 — contrat de réemploi ; aucune implémentation des modules futurs. Statut produit global `IN_PROGRESS`, aucune baseline visuelle finale verrouillée prématurément.

| Famille | Primitive disponible | Admin / Commerce / Projet | Ressources/RH | Compétences | Qualité/Risques | Finance | Documents | Pilotage | P6ONE AI |
|---|---|---|---|---|---|---|---|---|---|
| Header / Help | P6PageHeader / P6HelpAction | IMPLEMENTED, validation finale ouverte | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Workflow / tabs | P6WorkflowSelector / tabs Golden | IMPLEMENTED, usages à finaliser | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Data / search / filter / views | P6DataTable / toolbar / SearchField / ViewSwitcher | IMPLEMENTED, validation ouverte | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| KPI / Card / Badge | P6KpiCard / EntityCard / SemanticBadge | IMPLEMENTED, validation ouverte | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Charts / map | P6ChartCard / WorldChoropleth / chartStyle | IMPLEMENTED, raccordements ouverts | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Form / drawer / date | P6BusinessForm / GoldenDrawer / FormFooter / DateInput | IMPLEMENTED, contrat complet à prouver | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Actions / accordion / fullscreen | ActionMenu / P6Accordion / P6FullscreenSurface | IMPLEMENTED, validation ouverte | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE | READY_TO_REUSE |
| Raccordement métier du module futur | Contrat / permissions / sources du module | Hors nouveau chantier | FUTURE | FUTURE | FUTURE | FUTURE | FUTURE | FUTURE | FUTURE |

`READY_TO_REUSE` signifie composant réel disponible, pas module livré ni acceptation finale. Après véritable PASS, réemploi obligatoire ; aucune variante locale de table, header, aide, badge, date, couleur ou fullscreen sans différence métier documentée.

Les futurs modules doivent fournir leurs données et permissions canoniques, leur locale, unités et taxonomies, leur règles de révision. Ils ne doivent ni dupliquer un master ni élargir un droit pour adapter l'UI. Les adaptateurs Hr existants ne constituent pas un point de départ autorisé pour recréer un second standard.
