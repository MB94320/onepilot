/** LOT6A contracts, not activated workflows or new persisted business truth. */
export const BusinessPageContract = {
  sections: ['header/context','max 4 primary KPIs','alerts','primary visual','analysis','data','history','linked objects','help'],
  table: 'P6DataTable: header sort/filter, result count, export/copy when implemented, real fullscreen, actions 0/1/2+, overflow 2 + N',
  authorization: 'trusted tenant + entitlement + permission + scope/grant before business query',
  ai: 'context(entity,scope,sourceVersion) contract only; no execution before LOT11',
} as const;
export const HrLifecycleContract = {
  onboarding: ['pre-arrival','documents','access','manager','training','week/month checkpoints'],
  interviews: ['annual','professional'],
  probation: ['start','end','renewal','decision','history'],
  offboarding: ['notice','handover','access removal','equipment return','closure proof'],
  resourceKinds: ['internal','external','subcontractor','provider'],
  time: ['planned','actual','project','lot','activity','activity type','manager validation','cost lineage'],
  costs: ['employer cost','CJM','TJM','loaded hourly cost'],
  confidentiality: 'resource read does not grant salary/cost read; field-scoped server projection',
  skills: ['family','level','target','validation','evidence','certificate','expiry','need','gap'],
} as const;
export const QualityContract = {
  standards: ['ISO 9001','EN 9100','ISO 27001 — extensible reference only'],
  audit: ['reference version','chapter','requirement','evidence','conformity','finding','owner','action','due','closure proof'],
  fiveWhy: ['problem','why1','why2','why3','why4','why5','root cause','canonical actions','evidence'],
  ishikawa: ['problem','configurable 6M branches','causes','evidence','canonical actions'],
  capa: ['containment','root cause','corrective','preventive','owner','due','evidence','effectiveness','closure'],
  satisfactionV1: ['customer_listening','planning','technical_skills','monitoring','risk_management'],
  satisfaction: 'five configurable/versioned axes; preserve existing V1 until explicit new version',
  supplier: ['OTD','OQD','NCR','CAPA','cost','delivery','quality','responsiveness'],
} as const;
export const FinanceContract = {
  measures: ['budget','actual','committed','forecast','ETC','EAC','cost','revenue','invoiced','collected','cash'],
  margins: {gross:'recognized revenue minus direct costs',operating:'gross margin minus allocated operating overhead',net:'operating result adjusted for complete financial/tax charges'},
  paymentTerms: [30,45,60,90,'custom contractual due date'],
  invoiceLifecycle: ['billable','issued','sent only after real send','due','partially paid','paid','overdue'],
  expense: ['amount','currency','VAT','private receipt','approval','reimbursement'],
  periods: ['PTD','YTD','MTD','CUSTOM'],
  missingLedger: 'invoice/cash allocation required before live DSO; period aggregate is not an invoice ledger',
} as const;
export const SearchContract = {
  global: 'server-scoped search over canonical sources; authorization before count/snippet; no index leak',
  objects: ['third party','contact','opportunity','project','action','resource','risk','document'],
  current: 'real local P6DataTable search; no dead global search entry',
} as const;
export const BusinessHelpEntries = [
  ['pilotage','Comprendre la performance et ses sources.','Synthèse, KPI, alertes, rapports.','Rôles autorisés du tenant ; Founder dans le contexte actif.','Filtrer période/périmètre ; explorer une source réellement disponible.','Commerce, Projets, Ressources, Qualité, Finance, Documents.'],
  ['commerce','Transformer une opportunité en exécution traçable.','Tiers, contacts, opportunités, offres, commandes, contrats.','Permissions Commerce et scopes autorisés.','Actions selon état ; les mutations sensibles sont auditées.','Projet issu du contrat ; finance et documents partagés.'],
  ['projects','Piloter engagement, délai, qualité et coût.','Portefeuille, WBS, planning, livrables, risques, performance.','Permissions Projets et affectations/scopes autorisés.','Baseline explicite ; plein écran réel ; OTD/OQD/DoD versionnés.','Commerce, Ressources, Qualité, Finance, Documents.'],
  ['resources','Relier personnes, compétences, capacité et activité.','Annuaire, cycle RH, compétences, staffing, temps, absences.','Permissions Ressources ; données RH sensibles limitées côté serveur.','Validation manager ; pas de rattachement automatique par nom.','Projets pour charge/temps ; Finance pour coûts autorisés.'],
  ['quality','Maîtriser risques, conformité et amélioration.','Risques, audits, NCR, CAPA, causes, satisfaction, fournisseurs.','Permissions Qualité et scopes audit/projet autorisés.','Clôture avec preuves ; aucun audit de sécurité modifiable.','Action/Risk/Deliverable identiques à Projets ; Documents pour preuves.'],
  ['finance','Séparer production, facturation, encaissement et marge.','Budgets, réalisé, engagé, prévisions, frais ; ledgers à compléter.','Permissions Finance ; confidentialité des coûts conservée.','Choisir PTD/YTD/MTD ; absence de source = Non disponible.','Commerce pour engagements, Projets pour EVM, Ressources pour coûts.'],
  ['documents','Retrouver la bonne version et ses droits.','Bibliothèque, modèles, metadata, versions et liens métier.','Permissions Documents et classification/scopes autorisés.','Exporter seulement les formats réellement disponibles.','Tous modules via un Document canonique et ses liens.'],
] as const;
