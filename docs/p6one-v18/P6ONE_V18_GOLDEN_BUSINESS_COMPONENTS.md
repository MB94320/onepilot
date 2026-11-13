# P6ONE SaaS V18 — Catalogue Golden métier

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

Route Founder serveur /internal/p6-golden. Primitives UILOT2 conservées ; catalogue métier + KPI + objets + glossaire ajoutés. Démo Pareto locale est annoncée comme pédagogique, jamais dataset tenant.

| Primitive | Shape | État | Réutilisation |
|---|---|---|---|
| P6KpiCard | Measurement + KpiDefinition | REUSE | P6KpiCard |
| P6TrendCard | date, value, comparison, coverage | CONTRACT_ONLY | LOT6B–D |
| P6MetricGroup | max 4 primary measurements | REUSE | P6KpiGroup |
| P6DataTable | canonical row IDs + typed columns | REUSE | P6DataTable |
| P6CardGrid | canonical row IDs + actions | REUSE | P6DataTable.renderCard |
| P6Kanban | columns(id,label,wipLimit), cards(id,columnId), allowedTransitions | CONTRACT_ONLY | LOT6B–D |
| P6Gantt | tasks, baseline/actual/forecast, dependencies, milestones | REUSE | ProjectGanttBoard |
| P6Wbs | nodes(id,parentId,kind,reference), acyclic hierarchy | REUSE | ProjectWbsBoard |
| P6Pert | tasks(duration,predecessors), computed float | REUSE | ProjectPertBoard |
| P6SCurve | date,planned,actual,forecast,PV/EV/AC | CONTRACT_ONLY | LOT6B–D |
| P6Waterfall | start, signed deltas, end | CONTRACT_ONLY | LOT6B–D |
| P6Funnel | stage, count, cohort | CONTRACT_ONLY | LOT6B–D |
| P6Pareto | categories descending, cumulativePercent, 80% line | CONTRACT_ONLY | LOT6B–D |
| P6Choropleth | ISO country/region geometry + measurement + coverage | REUSE : P6WorldChoropleth | Primitive canonique existante ; voir actualisation ci-dessous |
| P6Heatmap | row/column IDs, value, unit, scale | CONTRACT_ONLY | LOT6B–D |
| P6RiskMatrix | probability,impact,residual,policy | REUSE | ProjectRiskMatrix |
| P6SkillsMatrix | resourceId,skillId,current,target,required,evidence | REUSE | HrTalentModulePage |
| P6AuditMatrix | reference,requirement,response,evidence,score | REUSE | AuditComplianceBoard |
| P6Radar | 5 versioned axes, min/max, complete coverage | REUSE | ProjectChartPanel |
| P6Scorecard | subject,criteria,weights,evidence,coverage | CONTRACT_ONLY | LOT6B–D |
| P6Timeline | events(id,date,kind,target) | REUSE | ProjectTimelineBoard |
| P6Gauge | value,range,thresholdPolicy | CONTRACT_ONLY | LOT6B–D |
| P6Progress | completed,total,unit,unknowns | CONTRACT_ONLY | LOT6B–D |
| P6ActivityFeed | immutable events, actor, authority, target | REUSE | project_audit_events |
| P6Alert | ruleKey,scope,severity,target,evidence,asOf | CONTRACT_ONLY | LOT6B–D |
| P6Recommendation | ruleKey,target,reason,proposedAction,approval | CONTRACT_ONLY | LOT6B–D |
| P6Drilldown | tenant,entity,filter,sourceVersion,permission | CONTRACT_ONLY | LOT6B–D |
| P6BusinessCalendar | BusinessCalendar + calendar source coverage | CONTRACT_ONLY | LOT6B–D |
| P6PeriodSelector | MTD/YTD/PTD/CUSTOM, asOf, timezone | CONTRACT_ONLY | LOT6B–D |
| P6PlanningView | scale day/week/month/quarter/year, canonical IDs | CONTRACT_ONLY | LOT6B–D |
| P6Ishikawa | problem,branches(6M configurable), causes,evidence | CONTRACT_ONLY | LOT6B–D |
| P6FiveWhy | problem,why answers,rootCause,actions,evidence | CONTRACT_ONLY | LOT6B–D |

## Contrat commun

Props tenantId/scope/asOf/data/coverage/loading/error/onDrilldown/authorization. États vide, inconnu, loading, erreur et couverture partielle distincts. Keyboard alternative, labels FR/keysENES, Tooltip+aria, reducedmotion, light/dark. Aucun onDrilldown/action visible sans destination réelle et droits. Export formats selon moteur réel ; captions expliquent source/cohorte/version.

Fullscreen : P6FullscreenSurface unique, viewport width/height utiles, toolbar/header/time-axis sticky, body flex min-height0 scrolling naturel, pagination visible. Même dataset/état, pas grosse requête ni clone complet. Chart redraw responsive/axes recalculés ; Gantt maximise tâches visibles, panneau gauche redimensionnable si moteur le permet ; pas card fixe centrée dans grande modal.

## Règles spécifiques

- Kanban : états métier source, transitions serveur autorisées, WIP configurable avec message, keyboard move alternatif, compte réel, pas mutation locale non persistée.
- WBS : project→lot→work package→activity/deliverable, IDs canonique, acyclic, collapse persistant si modèle réel.
- Gantt : baseline/actual/forecast distincts, dépendances/jalons/calendrier, échelles day/week/month/quarter/year, chemins critiques calculés. Conserver moteur Project existant.
- PERT : DAG validé, ES/EF/LS/LF/slack et criticalPath calculés ; pure helper LOT6A couvre FS sans lag ; adapter SS/FF/SF/contraintes/calendrier avant adoption prod.
- Scurve : PV/EV/AC même baseline/période, planned/actual/forecast identifiables, source absente non courbe inventée.
- Pareto : catégories décroissantes + cumul réel% + ligne80%, zéro total inconnu, doublons agrégés explicitement upstream ; helper testé et démo locale.
- Choropleth : pays/région ISO+géométrie validée/licence/source, mesure/unité/coverage, unknown distinctzero, navigation accessible par table, pas carte décorative.
- Ishikawa : problème, 6M configurable, causes/preuves/liensactions. FiveWhy : problème/5questions/causeracine/preuves/Actioncanonique ; pas nouvel objet CAPA duplicatif.
- Radar : axes/échelle/version stables, cinq axes satisfactionV1 conservés ; missing non0.
- Scorecard : critère/poids/version/évidence/coverage, scores locaux non nouveau truth.
- Waterfall/funnel/heatmap/gauge/progress : unité/cohorte/échelle/politique explicitement déclarées.
- Alert : rule/version/source/date/severity/tenant/target, mutation uniquement via contrat réel.
- Recommendation : suggestion/source/justification/approbation, aucune exécution IA dans LOT6A.

Contrats inspirés des notions officielles [Jira Kanban](https://www.atlassian.com/software/jira/features/kanban-boards), [Microsoft critical path](https://support.microsoft.com/en-us/project/manage-your-project-s-critical-path), [Primavera baseline](https://docs.oracle.com/cd/G48902_01/English/User_Guides/p6_pro_user/creatingbaselines.htm), [ASQ outils qualité](https://asq.org/quality-resources/seven-basic-quality-tools). Aucun écran fournisseur copié.

## Actualisation contrôlée du20/10/2026

Le registre local déclare34 clés uniques, pas32 : les anciennes mentions de32
ne sont pas une obligation de supprimer deux contrats. Son test vérifie maintenant
la cardinalité34, l'unicité et les propriétés de chacune des34entrées.
La carte canonique `P6WorldChoropleth` existe et est déjà reconnue par la baselineUI
et les matrices d'implémentation : `P6Choropleth` est REUSE, pas CONTRACT_ONLY.
Le test vérifie aussi le nom du composant exporté ; Pareto, Ishikawa et FiveWhy
restent CONTRACT_ONLY dans ce registre. Aucun composant n'a été recréé ou déclassé
pour rendre le test vert. Les décisions historiques restent datées, non réécrites.
