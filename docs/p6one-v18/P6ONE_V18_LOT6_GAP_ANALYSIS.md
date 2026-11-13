# P6ONE SaaS V18 — Gap analysis et plan LOT6

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

## Classification actionnable

| Classe | Cible | Décision / lot |
|---|---|---|
| KEEP | meilleurs tableaux Projects, Gantt/WBS/PERT, RH/audit/radar | Conserver anatomie/actions/données ; adapter primitives quand justifié, LOT6B/C |
| ENRICH | KPI/dates de baseline/calendriers/coverage | Brancher registre/version et sources frozen baseline ; LOT6B/C/D |
| MERGE | clients/tiers, skills, temps, grants legacy | Mapping FK explicite, sans fusion par nom ; grants legacy jamais source de droits V18 ; LOT6B/C |
| MOVE | fournisseur/performance client | Qualité, projection Commerce/projet ; pas copie d’objet ; LOT6C |
| RENAME | RH→Ressources visuel, workspace→Documents alias | Pas renommage technique massif ; navigation locale des modules en LOT6B–E |
| REBUILD | visuels locaux qui divergent du Golden | Seulement module dans son lot dédié, après comparaison Golden ; pas reconstruit LOT6A |
| REMOVE | actions mortes, doublons plan/role, faux zéro/success | Absents sur nouvelles surfaces ; legacy revues dans le lot dédié |
| MISSING | ledger Invoice/CashReceipt, offboarding complet, Complaint/Waiver, adaptateur de numérotation atomique | Modèle/gate futurs LOT6C/D ; pas nouveau SQL LOT6A |

## Lacunes prioritaires et garde

1. Sources invoice/cash absentes comme ledger canonique dans inventaire inspecté : DSO live indisponible ; agrégat de période ne prouve pas l’encaissement d’une facture.
2. BaselineDue livrable doit être une référence figée/versionnée ; planned_date mutable ne suffit pas.
3. Calendrier ouvré organisation/ressource pays/région + source validée ; helper pur prêt mais pas connecté à toutes les pages.
4. SS/FF/SF/lag/contraintes de planning local existantes : helper CPM LOT6A FS sans lag seulement ; ne pas l’appliquer silencieusement à tous les projets.
5. document_versions : parent/FK catalogue et mapping project_clients à valider avant migration.
6. hr_skills/hr_skill_catalog et doubles sources de temps : allocation FK à préserver.
7. FiveWhy/8D champs réels ; Ishikawa et complaints/waivers restent des contrats.
8. Satisfaction V1 cinq axes existants à préserver ; aucune conversion vers cinq autres axes sans nouvelle version.
9. RH offboarding checklist, historique des décisions d’essai, projection serveur des coûts confidentiels à enrichir.
10. LEGACY_RH_DELETE_AUDIT_FK_DEFECT conservé au backlog, deux ressources synthétiques ASTERIA non rattachées conservées. Aucun DELETE.
11. Tables legacy sans RLS et advisors LOT5 ne sont pas corrigés ni masqués ; avant réutilisation backend en écriture LOT6B–D vérifier policies/ACL/scopes. Aucun chemin legacy non autorisé branché en LOT6A.
12. Les widgets CONTRACT_ONLY ne sont pas de nouvelles visualisations exécutables livrées ; algorithmes, metadata et prévisualisations seulement. Aucun nouveau seed ni dataset copié.

## Plan de livraison/gates

LOT6B Commerce/Projects : source commerciale→project, mapping d’entités canoniques, adaptateurs planning/KPI, vrais workflows.
LOT6C RH/Skills/Quality : calendars/time/cost/mapping compétences, lifecycle/RCA/CAPA/audits/satisfaction.
LOT6D Finance/Docs/Pilotage : ledger facture/encaissement sous GO si DDL, adaptateur de numérotation atomique, exports/report360 et agrégats.
LOT6E consolidation Golden/links/labels/help/icon/color/keyboard/responsive.
LOT7 E2E : opportunité→commande→project→staffing→timesheet→quality→finance→document/audit ; matrice A/B/C/rôles/entitlements et DB/second read/F5.

Aucun nouveau candidat SQL LOT6A : sources sont lues/contractualisées, pas mutées. Donc replay PG17.6/rollback ne sont pas exigibles pour un SQL inexistant ; acquis LOT5 maintenus. Toute adaptation persistante future a son candidat unique+SHA+PG17.6+rollback+GO.

## Benchmark primaire — inspiration, pas copie

- Salesforce : opportunité comme objet pipeline [Trailhead](https://trailhead.salesforce.com/content/learn/modules/business-pipeline-quick-look/build-your-pipeline-engine).
- HubSpot : règles de transition de pipeline [documentation](https://knowledge.hubspot.com/object-settings/set-up-pipeline-rules?is_listing=false).
- monday : dashboard configurable [documentation](https://support.monday.com/hc/en-us/articles/26233702292114-Configure-your-Dashboard).
- SAP : capacité/allocation projet [documentation](https://help.sap.com/docs/SAP_PORTFOLIO_AND_PROJECT_MANAGEMENT/e2fe674bd1ec4bdba3ba2a4292177e4f/4ae1a53a63404d59e10000000a42189c.html).
- ServiceNow : risque/conformité/gouvernance [documentation](https://www.servicenow.com/docs/r/xanadu/governance-risk-compliance/r_WhatIsGRC.html).
- Jira : workflow Kanban/WIP [documentation](https://www.atlassian.com/software/jira/features/kanban-boards).
- MSProject : chemin critique [documentation](https://support.microsoft.com/en-us/project/manage-your-project-s-critical-path).
- Primavera : baseline de comparaison [documentation](https://docs.oracle.com/cd/G48902_01/English/User_Guides/p6_pro_user/creatingbaselines.htm).
- PowerBI : drillthrough filtré vers la source [documentation](https://learn.microsoft.com/en-ca/power-bi/create-reports/desktop-drillthrough).
- QMS : outils qualité/root causes [ASQ](https://asq.org/quality-resources/root-cause-analysis/tools).

Ces décisions P6ONE sont une synthèse d’architecture, pas une équivalence certifiée aux solutions citées ni une promesse de fonctions non livrées.
