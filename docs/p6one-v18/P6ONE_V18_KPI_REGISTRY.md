# P6ONE SaaS V18 — KPI Registry

LOT6A · 2026-10-03 · architecture locale. LOT0–5 PASS conservés. Aucun SQL distant, seed, paiement ou agent IA ajouté.

Source exécutable unique : src/lib/business/kpis.ts ; KpiRegistry réutilisé dans v18-core et catalogue. 35 définitions, FR/EN/ES, version1 ; aucune formule dupliquée dans une nouvelle page.

## Définitions / source / consommateurs

| Clé | FR | Formule | Unité | Source requise | Modules |
|---|---|---|---|---|---|
| OTD | Livraison à l’heure | 100 × livrés à temps / livrés ; aucune échéance manquante | % | project_deliverables.baseline contract + actual_delivery_date | projects, quality, pilotage |
| OQD | Qualité au premier passage | 100 × first_time_right true / livrés ; aucun état inconnu | % | project_deliverables.first_time_right | projects, quality, pilotage |
| DoD | Profondeur du retard | Σ workingDays(échéance de référence exclusive, min(livraison,asOf) inclusive) | jours ouvrés | project_deliverables + hr_holidays + hr_work_schedules | projects, quality, pilotage |
| DSO | Délai d’encaissement réalisé | Σ(montant encaissé × jours calendaires facture→encaissement) / Σ montants encaissés | jours | invoice + cash receipt link (gap métier) | finance, pilotage, commerce |
| InvoiceLag | Délai de facturation | date facture − date événement facturable | jours | billable event + invoice (gap métier) | finance, projects |
| SPI | Performance délai | EV / PV ; PV > 0 | ratio | project_financial_periods | projects, finance, pilotage |
| CPI | Performance coût | EV / AC ; AC > 0 | ratio | project_financial_periods | projects, finance, pilotage |
| EAC | Coût à terminaison | AC + ETC ; méthode explicitée | EUR | project_financial_periods | projects, finance, pilotage |
| ETC | Reste à dépenser | Σ coûts restants prévus ; ou EAC − AC si même méthode | EUR | project_financial_periods.forecast_to_complete | projects, finance |
| EV | Valeur acquise | Σ budget baseline activité × avancement physique vérifié | EUR | project_financial_periods.earned_value | projects, finance |
| PV | Valeur planifiée | Σ budget baseline planifié jusqu’à asOf | EUR | project_financial_periods.planned_value | projects, finance |
| AC | Coût réel | Σ coûts imputés sur période | EUR | project_financial_periods.actual_cost | projects, finance |
| GrossMargin | Marge brute projet | revenu reconnu − coûts directs ; taux / revenu si >0 | EUR / % | project_financial_periods + cost lineage | finance, projects, pilotage |
| NetMargin | Marge nette | résultat net / revenu ×100 ; politique comptable requise | % | charges/fiscalité (gap métier) | finance, pilotage |
| Budget | Budget approuvé | Σ budget baseline approuvé | EUR | project_baselines.budget_amount | projects, finance |
| Actual | Réalisé | Σ coûts réels sans doublon | EUR | project_financial_periods | finance, projects |
| Committed | Engagé | Σ engagements ouverts nets des coûts déjà imputés | EUR | order/cost allocation (gap métier) | finance, projects |
| Forecast | Prévision | AC + coûts restants prévus | EUR | project_financial_periods | finance, pilotage |
| Revenue | Revenu | Σ revenu reconnu période | EUR | project_financial_periods.production_amount | finance, pilotage |
| Invoices | Facturé | Σ factures émises nettes des avoirs | EUR | invoice ledger (gap métier) | finance, commerce |
| Cash | Encaissé | Σ encaissements liés nets des remboursements | EUR | cash receipt ledger (gap métier) | finance, pilotage |
| Utilization | Utilisation | 100 × heures productives / capacité nette >0 | % | hr_time_activity_entries + calendars | resources, projects |
| Capacity | Capacité | Σ heures calendrier contrat − absences | heures | hr_work_schedules + hr_absence_requests | resources, projects, pilotage |
| Load | Charge | Σ planned_hours affectations actives | heures | project_staffing_assignments | resources, projects |
| Bench | Disponibilité non affectée | max(capacité − charge,0) | heures | calendars + project_staffing_assignments | resources, pilotage |
| SkillCoverage | Couverture compétences | 100 × besoins couverts / besoins requis >0 | % | project_skill_requirements + hr_employee_skills | resources, projects |
| NCRRate | Taux de non-conformité | 100 × contrôles non conformes / contrôles réalisés | % | project_nonconformities + control cohort (gap) | quality, pilotage |
| CAPAAging | Ancienneté CAPA | asOf − opened_at ; retard calculé séparément | jours | project_actions + project_nonconformities | quality, pilotage |
| AuditScore | Score audit | 100 × Σ poids scores / Σ poids applicables | % | project_audit_responses + project_audit_questions | quality, projects |
| CustomerSatisfaction | Satisfaction client | Σ notes axes / nombre axes répondus ; couverture affichée | note | project_satisfaction_surveys | quality, projects, commerce |
| SupplierScore | Performance fournisseur | Σ poids × scores normalisés ; couverture requise | note | supplier evidence links (gap métier) | quality, commerce |
| WinRate | Taux de succès | 100 × gagnées / (gagnées + perdues) | % | commercial_opportunities.stage | commerce, pilotage |
| Conversion | Conversion | 100 × entrants convertis / entrants étape | % | commercial_opportunities + stage history (gap) | commerce |
| PipelineCoverage | Couverture pipeline | Σ opportunités qualifiées / objectif >0 | ratio | commercial_opportunities + sales target (gap) | commerce, pilotage |
| SalesCycle | Cycle de vente | moyenne jours qualification→clôture | jours | opportunity stage history (gap) | commerce |

Chaque définition contient labelsEN/ES, definition, scope, refresh, availability, thresholds.policy=CONFIGURABLE_NOT_ASSUMED et direction, statusColors=ColorRegistry, icon, drilldown(entity/filter/routeReady=false), consumingModules, owner, version. Les seuils chiffrés doivent être explicitement approuvés/configurés ; pas de feu vert arbitraire. L’owner est la responsabilité fonctionnelle, pas un nom personnel hardcodé.

## Contrats de calcul exécutables

- OTD : cohorte livrée dans période ; livraison <= échéance baseline figée. Dénominateur = livrés, pas nombre total prévu. Échéance absente rend le résultat indisponible.
- OQD : même cohorte ; first_time_right explicite ; unknown ≠ false/true.
- DoD = Depth of Delay : somme jours ouvrés entre échéance exclusive et min(livraison,asOf) inclusive, pour cohorte exigible. Week-end/jours fériés/overrides selon calendrier validé. Jamais Definition of Done. Sans calendrier/sourcebaseline, indisponible.
- DSO : variante produit « délai d’encaissement réalisé », pondérée par encaissements ; facture→cash, partiels distincts. Ce n’est pas l’estimateur DSO comptable encours/CA ni InvoiceLag. Source invoice/cash absente aujourd’hui : aucune valeur live inventée.
- InvoiceLag : événement facturable→émission ; paymentAging compare due/asOf/solde réel.
- MTD/YTD/PTD/custom bornes explicites ; dates IANA converties en date métier avant appel, PTD sans début projet refusé.
- EVM toujours même baseline/date/périmètre ; division par0/sourceincomplète = Non disponible, pas0.

Les calculs purs n’accèdent pas à Supabase. Toute requête source est auth-scoped avant calcul, puis contrôle tenant interne pour éviter mélanges. Measurement porte valeur nullable, availability, sourceCount et reason. Les pages legacy ne sont PAS toutes migrées à ces formules en LOT6A : adaptateurs/source lineage/recette métier LOT6B–D, sans remplacer les meilleurs écrans Projects.

BusinessCalendar : tenantId,timezone IANA,countryCode,regionCode?,weekendDays,holidays,workingOverrides,version. Sources existantes hr_holiday_calendars/hr_holidays/hr_work_schedules. L’absence de calendrier déclaré n’autorise pas un calendrier français implicite. Date-only stricte évite calculs DST en millisecondes.

Référence de distinction des variantes financières : [Oracle DSO](https://docs.oracle.com/en/cloud/saas/financials/25d/faofc/days-sales-outstanding.html). La formule produit ci-dessus est une décision P6ONE explicitement nommée, pas une citation de norme comptable.

