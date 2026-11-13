# P6ONE SaaS V18 — Cross-module object map

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

Source contrôlée localement + information_schema DEV en lecture seule. 70 bindings ; source null = MISSING, une expression source = projection existante à adapter, pas table nouvellement créée. L’inventaire n’est pas une certification RLS de chaque table legacy.

| Objet | Source/projection | Alias legacy | Consommateurs | Classe | Décision |
|---|---|---|---|---|---|
| Membership | organization_members | — | all | ENRICH | Appartenance distincte du rôle et de l’abonnement |
| Role | canonical_role_registry | — | all | ENRICH | Autorité canonique LOT1, pas une fonction métier |
| Permission | canonical_permission_registry + canonical_role_permissions | — | all | ENRICH | READ/WRITE/VALIDATE/APPROVE/SHARE/ADMIN |
| Grant | canonical_access_grants | platform_access_grants, project_access_grants | all | MERGE | Grants V18 uniquement ; legacy n’est pas une source de droits V18 |
| Entitlement | canonical_plan_entitlements + canonical_entitlement_registry | — | all | ENRICH | Plan/version + capacités ; distinct IAM |
| Plan | platform_plans | — | subscriptions, admin | ENRICH | Catalogue LOT5 existant |
| PlanVersion | platform_plan_versions | — | subscriptions, admin | ENRICH | Prix et capacités souscrits immuables |
| Subscription | platform_subscriptions | — | subscriptions, admin | ENRICH | Relation tenant/version et lifecycle |
| Seat | canonical_tenant_seats | — | subscriptions, admin | ENRICH | Projection personne logique ; licence achetée et plafond technique distincts |
| Person | profiles + hr_employees | — | all | ENRICH | Projection d’identité liée explicitement ; aucune fusion par nom |
| BusinessCalendar | hr_holiday_calendars + hr_holidays + hr_work_schedules | — | all | ENRICH | Pays/région/timezone IANA, adaptateur futur et couverture explicite |
| Organization | organizations | — | all | ENRICH | Tenant boundary |
| ThirdParty | external_organizations | clients, project_clients, fournisseurs, prospects, companies | commerce, projects, finance | MERGE | Rôles prospect/client/fournisseur/prestataire, pas copies |
| Contact | contacts | clients.contact, offres.contact_client | commerce, projects | MERGE | Identité explicite |
| Opportunity | commercial_opportunities | offres | commerce, projects, pilotage | MERGE | Historique étapes à enrichir |
| Quote | commercial_documents | offres_fiche_technique | commerce, documents | MERGE | document_type quote ; préserver Go/NoGo legacy |
| Order | commercial_documents | commandes, commande_lignes | commerce, projects, finance | MERGE | document_type order ; détails lignes legacy à adapter |
| Contract | commercial_documents | — | commerce, projects, documents | ENRICH | document_type contract ; clauses/version à enrichir |
| Project | project_projects | projects | projects, pilotage, finance | MERGE | Réutiliser lien commercial |
| Program | project_programs | — | projects, pilotage | ENRICH | Agrégat de projets |
| Portfolio | project_portfolios | — | projects, pilotage | ENRICH | Portefeuille |
| Lot | project_work_packages | — | projects | ENRICH | Distinguer niveau lot dans hiérarchie sans dupliquer |
| WorkPackage | project_work_packages | — | projects | ENRICH | parent_work_package_id |
| WBSNode | project_work_packages + project_tasks | — | projects | ENRICH | Projection hiérarchique, pas nouvelle table |
| Activity | project_tasks | — | projects, resources | ENRICH | task_kind |
| Task | project_tasks | tasks | projects | MERGE | Tâche de planning distincte d’action de suivi |
| Action | project_actions | — | all | ENRICH | Objet transverse ; origin/source_entity links |
| Decision | project_actions | — | projects, pilotage | ENRICH | action_type/decision ; historique structuré gap |
| Milestone | project_milestones | — | projects, finance | ENRICH | Jalon non dupliqué |
| Deliverable | project_deliverables | — | projects, quality, documents | ENRICH | Même livrable dans Project et Quality |
| Planning | project_tasks + project_baselines | — | projects, resources | ENRICH | Projection baseline/actual/forecast |
| Dependency | project_dependencies | — | projects | ENRICH | Types FS/SS/FF/SF existants ; CPM adapter requis |
| Resource | hr_employees | — | resources, projects, quality, finance | ENRICH | user_id facultatif, pas duplication compte |
| User | profiles + auth.users | — | profile, admin | ENRICH | SELF et Auth canonique distincts de RH |
| Skill | hr_skill_catalog | hr_skills | resources, projects | MERGE | Mapping explicite des FK, aucun merge automatique |
| Assignment | project_staffing_assignments | project_task_assignments | projects, resources | MERGE | Deux granularités : besoin staffing vs tâche, liaison explicite |
| Capacity | hr_work_schedules + hr_absence_requests | — | resources, projects | ENRICH | Projection calendrier contrat |
| Load | project_staffing_assignments | — | resources, projects | ENRICH | Projection affectations |
| Time | hr_time_activity_entries | project_time_entries | resources, projects, finance | MERGE | Une saisie source ; allocation lot/tâche gap |
| Absence | hr_absence_requests | — | resources | ENRICH | Approvals et solde existants |
| Interview | hr_review_items + hr_review_cycles | — | resources | ENRICH | Annuel/professionnel distincts |
| Onboarding | hr_onboarding_plans | — | resources | ENRICH | checklist_items existant |
| Probation | hr_employee_contracts | — | resources | ENRICH | Champs existants, décisions/historique à enrichir |
| Notice | hr_employee_contracts | — | resources | ENRICH | notice_duration_months seul ne couvre pas notification/fin |
| Risk | project_risks | — | projects, quality, pilotage | ENRICH | Une source transverse |
| RiskOpportunity | project_risks | — | projects, quality | ENRICH | risk_type |
| Audit | project_audits | — | quality, projects | ENRICH | Audit métier distinct audit sécurité |
| Finding | project_audit_responses | — | quality | ENRICH | Évidence/comment ; finding structuré gap |
| NCR | project_nonconformities | — | quality, projects | ENRICH | Lien action canonique |
| CAPA | project_actions + project_nonconformities | — | quality, projects | ENRICH | Pas nouvelle copie d’action |
| Cause | project_nonconformities | — | quality | ENRICH | five_whys/eight_d existants ; Ishikawa structuré gap |
| Budget | project_baselines + project_financial_periods | — | finance, projects | ENRICH | Version baseline et période distinctes |
| Cost | project_financial_periods + hr_time_activity_entries | — | finance, projects, resources | ENRICH | Lineage imputation, pas double comptage |
| Expense | finance_expense_items | — | finance, resources | ENRICH | Justificatifs privés |
| ExpenseReport | finance_expense_reports | — | finance, resources | ENRICH | Manager/Finance approvals |
| Revenue | project_financial_periods | — | finance, projects | ENRICH | production_amount selon règle explicite |
| Forecast | project_financial_periods | — | finance, projects, pilotage | ENRICH | forecast cost/production/invoice |
| Document | platform_document_catalog | project_deliverables.evidence_url | documents, all | MERGE | Metadata générique et liens document à consolider ; evidence_url n’est pas copie documentaire |
| Version | document_versions | — | documents, all | ENRICH | Parent document_id doit être validé contre catalogue |
| Template | platform_document_catalog | — | documents, all | ENRICH | Templates typés ; ne pas confondre fichier généré/instance |
| KPI | KpiRegistry | — | all | ENRICH | Projection versionnée même formule |
| Alert | MISSING | — | all | MISSING | Contrat rule-based sans nouvel inbox |
| Recommendation | MISSING | — | all | MISSING | Contrat supervisé, IA LOT11 seulement |
| Lead | MISSING | — | commerce | MISSING | Rôle prospect existant ; acquisition/qualification lead à modéliser |
| Offboarding | MISSING | — | resources | MISSING | departure_date existe mais pas checklist complète |
| Complaint | MISSING | — | quality, commerce | MISSING | Écart client explicite à relier NCR/CAPA |
| Waiver | MISSING | — | quality, projects | MISSING | Dérogation approbation/restrictions |
| Invoice | MISSING | project_financial_periods.invoice_* | finance, commerce | MISSING | Ledger canonique absent de cet inventaire ; agrégat period non facture atomique |
| CashReceipt | MISSING | project_financial_periods.collected_amount | finance | MISSING | Affectation cash→invoice manquante ; DSO live indisponible |
| Approval | MISSING | — | all | MISSING | Moteurs locaux existants, contrat générique à relier sans écraser |

Invariant : même ID Risk Project/Quality ; même ResourceRH/Project ; même DocumentGED/Project ; même ThirdPartyCommerce/Finance ; même Actiontransverse.
Task est une activité planning, Action un objet de suivi. Le registry legacy canonical/objects peut encore classifier Task comme action : l’adaptateur futureLOT6B devra corriger explicitement cette ambiguïté sans fusionner les IDs.
Legacy project_clients FK project_projects.client_id reste intacte ; ne pas substituer external_organizations.id sans mapping vérifié.
hr_skills vs hr_skill_catalog : conserver liensréels et mapperFK ; pas mergeparnom.
project_time_entries vs hr_time_activity_entries : préserver lot/task allocation, choisir saisieRHsource unique et ingestionidempotente.
document_versions.document_id : vérifierFKparent avant généralisation du catalogue documents.
Aucune de ces consolidations DB n’est appliquée par LOT6A.

