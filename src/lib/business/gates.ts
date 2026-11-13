export type GateKind = 'QUALIFICATION' | 'AVV' | 'QUOTE' | 'ORDER' | 'HANDOVER' | 'LAUNCH' | 'DESIGN' | 'READY_FOR_DELIVERY' | 'SELF_CHECK' | 'CROSS_CHECK' | 'MANAGER_APPROVAL' | 'QUALITY_APPROVAL' | 'CLOSURE';
export type GateCriterion = { key: string; label: string; category: string; weight: number; mandatory: boolean; critical: boolean; evidenceRequired?: boolean };
export type GateAnswer = { key: string; result: 'OK' | 'KO' | 'NA'; comment?: string; evidence?: string };
export type GatePolicy = { go: number; conditional: number; allowWaiver: boolean };
/** Presentation only: persisted decision codes, approvals and scoring are unchanged. */
export function gateDecisionLabel(kind: string | undefined, decision: string) {
  if (kind === 'QUALIFICATION') {
    return ({ GO:'Qualifiée', CONDITIONAL_GO:'Qualifiée sous conditions', NO_GO:'Non qualifiée' } as Record<string,string>)[decision] ?? decision;
  }
  return ({ GO:'GO', CONDITIONAL_GO:'GO sous conditions', NO_GO:'NOGO' } as Record<string,string>)[decision] ?? decision;
}
export function gateRecommendationLabel(kind: string | undefined, recommendation: string) {
  const decision = ({ GO_RECOMMENDED:'GO', CONDITIONAL_GO:'CONDITIONAL_GO', NO_GO_RECOMMENDED:'NO_GO' } as Record<string,string>)[recommendation];
  if (decision) return `${gateDecisionLabel(kind, decision)} · recommandation`;
  return ({ BLOCKED:'Bloqué', IN_REVIEW:'Non évalué / en revue' } as Record<string,string>)[recommendation] ?? recommendation;
}
export const defaultGatePolicy: GatePolicy = { go: 80, conditional: 60, allowWaiver: false };
export function evaluateGate(criteria: readonly GateCriterion[], answers: readonly GateAnswer[], policy: GatePolicy = defaultGatePolicy) {
  if (!criteria.length || new Set(criteria.map(c => c.key)).size !== criteria.length || criteria.some(c => !c.key || !Number.isFinite(c.weight) || c.weight <= 0) || Math.abs(criteria.reduce((n,c) => n+c.weight,0)-100)>0.0001) throw new Error('INVALID_GATE_WEIGHTS');
  if (!(policy.go <= 100 && policy.go > policy.conditional && policy.conditional >= 0)) throw new Error('INVALID_GATE_THRESHOLDS');
  const map = new Map(answers.map(a => [a.key,a]));
  if (map.size !== answers.length || answers.some(a => !criteria.some(c => c.key === a.key) || !['OK','KO','NA'].includes(a.result))) throw new Error('INVALID_GATE_ANSWERS');
  // N/A is explicitly neutral, even for mandatory or critical criteria.
  const missing = criteria.filter(c => !map.has(c.key) || (c.evidenceRequired && map.get(c.key)?.result === 'OK' && !map.get(c.key)?.evidence?.trim())).map(c => c.key);
  const blockers = criteria.filter(c => c.critical && map.get(c.key)?.result === 'KO').map(c => c.key);
  const applicable = criteria.filter(c => map.get(c.key)?.result !== 'NA');
  const denominator = applicable.reduce((n,c) => n+c.weight,0);
  const score = denominator ? Math.round(10000*applicable.reduce((n,c)=>n+(map.get(c.key)?.result==='OK'?c.weight:0),0)/denominator)/100 : null;
  const recommendation = blockers.length ? 'BLOCKED' : missing.length || score === null ? 'IN_REVIEW' : score >= policy.go ? 'GO_RECOMMENDED' : score >= policy.conditional ? 'CONDITIONAL_GO' : 'NO_GO_RECOMMENDED';
  return { score, recommendation, missing, blockers, completed: answers.length, total: criteria.length, policy };
}
export function authorizeGateDecision(evaluation: ReturnType<typeof evaluateGate>, decision: 'GO' | 'CONDITIONAL_GO' | 'NO_GO', reason: string, canApprove: boolean, override = false) {
  if (!canApprove) throw new Error('ROLE_DENIED');
  if (!reason.trim()) throw new Error('REASON_REQUIRED');
  if (evaluation.missing.length || (evaluation.score === null && decision !== 'NO_GO')) throw new Error('GATE_INCOMPLETE');
  if (evaluation.blockers.length && decision !== 'NO_GO' && (!override || !evaluation.policy.allowWaiver)) throw new Error('CRITICAL_BLOCKER');
  if (override && !evaluation.policy.allowWaiver) throw new Error('WAIVER_NOT_ALLOWED');
  const recommended = ({ GO_RECOMMENDED:'GO', CONDITIONAL_GO:'CONDITIONAL_GO', NO_GO_RECOMMENDED:'NO_GO', BLOCKED:'NO_GO' } as Record<string,string>)[evaluation.recommendation];
  const conservative = decision === 'NO_GO' || (decision === 'CONDITIONAL_GO' && recommended === 'GO');
  if (decision !== recommended && !conservative && !override) throw new Error('OVERRIDE_REQUIRED');
  return { decision, reason: reason.trim(), override, auditRequired: true as const };
}
/** Missing or invalid templates are not a zero score or a successful review. */
export function inspectGateDraft(criteria: readonly GateCriterion[], answers: readonly GateAnswer[], policy: GatePolicy) {
  if (!criteria.length) return { evaluation: null, error: null };
  try { return { evaluation: evaluateGate(criteria, answers, policy), error: null }; }
  catch { return { evaluation: null, error: 'Cette checklist ne peut pas être évaluée. Vérifiez le template versionné et les réponses avant de poursuivre.' }; }
}
const categories = {
  QUALIFICATION: ['Adéquation stratégique','Besoin client identifié','Fiabilité client','Budget et décision client','Effort avant-vente','Ressources disponibles','Risques initiaux','Autorisation d’investissement AVV'],
  HANDOVER: ['Offre acceptée','Commande revue','Périmètre vendu et exclusions','Coûts et marge approuvés','Planning et jalons','Livrables et acceptation','Ressources et sous-traitance','Paiement et facturation','Risques et points ouverts','Documents et décisions transmis'],
  AVV: ['Besoin client','Périmètre et exclusions','Données d’entrée','Faisabilité technique','Ressources et compétences','Capacité','Planning et jalons','Coûts estimés','Prix et marge','Conditions de paiement','Risques acceptés','Exigences qualité','Clauses contractuelles','Sous-traitance','Sécurité des données','Livrables et responsabilités'],
  QUOTE: ['Périmètre','Hypothèses','Prix','Coûts et marge','Conditions','Planning','Livrables','Exclusions','Responsabilités','Sous-traitance','Risques','Qualité','Validité','Conditions de paiement','Cohérence technique et commerciale'],
  ORDER: ['Client','Référence offre et devis','Référence commande et PO','Montant et devise','Périmètre et quantités','Livrables et critères d’acceptation','Dates et jalons','Conditions de paiement','Facturation et adresse','Exigences techniques','Exigences qualité','Exigences documentaires','Propriété intellectuelle','Confidentialité','Responsabilités','Sous-traitance','Pénalités et risques','Points ouverts'],
  LAUNCH: ['Commande et contrat','Périmètre','WBS','Planning et jalons','Ressources et rôles','Risques','Livrables','Qualité','Communication','Documents','Facturation','Budget et marge','Sous-traitants','Entrées client','Outils et accès','Kick-off'],
  DESIGN: ['Preuve de spécification approuvée','Exigences et interfaces','Architecture et solution','Critères de vérification','Configuration et version','Risques de conception','Ressources et faisabilité','Décisions et réserves'],
  READY_FOR_DELIVERY: ['Contrôles internes terminés','Preuves qualité','Conformité au périmètre','Documents de livraison','Acceptation et destinataire','Risques résiduels','Conditions de livraison','Autorisation de diffusion'],
  SELF_CHECK: ['Template','Référence et version','Date, client et projet','Confidentialité','Contenu complet','Calculs et sources','Orthographe et mise en page','Annexes et liens','Exigences et critères d’acceptation','Format et nom du fichier'],
  CROSS_CHECK: ['Contenu technique','Calculs et sources','Exigences couvertes','Critères d’acceptation','Non-conformités corrigées','Preuve de contrôle indépendant'],
  MANAGER_APPROVAL: ['Contrôles terminés','Risques acceptés','Autorisation de diffusion'],
  QUALITY_APPROVAL: ['Exigences qualité','Non-conformités closes','Preuves complètes'],
  CLOSURE: ['Livrables terminés','Acceptation client','Actions critiques closes','Risques traités','Documents archivés','Temps complets','Facturation complète','Coûts capturés','Marge finale','Retour d’expérience','Satisfaction client','Transfert et rapport de clôture'],
} satisfies Record<GateKind,string[]>;
export const GateTemplates = Object.entries(categories).map(([kind, labels]) => ({
  kind: kind as GateKind, version: 1, title: { QUALIFICATION:'Gate 1 — Qualification AO',AVV:'Revue du dossier avant-vente',QUOTE:'Gate 2 — Revue GO / NOGO',ORDER:'Revue de commande',HANDOVER:'Transmission Commerce → Projet',LAUNCH:'Cadrage & lancement projet',DESIGN:'Approbation conception / spécification',READY_FOR_DELIVERY:'Autorisation de livraison projet',SELF_CHECK:'Auto-contrôle livrable',CROSS_CHECK:'Contrôle croisé',MANAGER_APPROVAL:'Approbation responsable',QUALITY_APPROVAL:'Approbation qualité',CLOSURE:'Revue de clôture' }[kind],
  policy: defaultGatePolicy,
  criteria: labels.map((label,i) => ({ key: `${kind.toLowerCase()}_${i+1}`,label,category:label,weight: i===labels.length-1 ? 100-Math.floor(100/labels.length)*(labels.length-1) : Math.floor(100/labels.length),mandatory:true,critical:i===0 || label.includes('marge') || label.includes('Sécurité'),evidenceRequired:label.includes('Preuve') })),
}));
export const deliveryLevels: readonly GateKind[] = ['SELF_CHECK','CROSS_CHECK','MANAGER_APPROVAL','QUALITY_APPROVAL'];
export function deliveryReady(required: readonly GateKind[], approvals: readonly {kind:GateKind;approved:boolean;actor:string}[], producer: string, segregated = true) {
  if (!producer || !required.length || new Set(required).size !== required.length || required.some(k=>!deliveryLevels.includes(k))) return false;
  return required.every(kind => approvals.some(a => a.kind === kind && a.approved && (kind !== 'SELF_CHECK' || a.actor === producer) && (kind !== 'CROSS_CHECK' || !segregated || a.actor !== producer)));
}
