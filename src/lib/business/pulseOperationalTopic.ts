export function pulseOperationalTopic(question: string) {
  const normalized = question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const risks = /\b(risques?|risks?)\b/.test(normalized);
  if (risks && /\b(tresorerie|cash(?:\s*flow)?|encaissements?|decaissements?)\b/.test(normalized)) return 'risk-cash';
  if (risks && /\b(commandes?|orders?)\b/.test(normalized) && /\b(projets?|projects?|prj-)/.test(normalized)) return 'project-chain';
  const delays = /\b(retards?|delays?|overdue|late)\b/.test(normalized);
  const costs = /\b(couts?|costs?|depenses?|expenses?)\b/.test(normalized);
  if (delays && costs && !/\b(?:retards? de paiement|late payments?|payment delays?)\b/.test(normalized)) return 'delay-cost';
  if (risks) return 'risks';
  const delivery = /\b(livraisons?|livrables?|deliver(?:y|ies|ables?)|bl)\b/.test(normalized);
  const billing = /\b(factur(?:e|es|ation|e[es]?|er)|bill(?:ing|ed)|invoic(?:e|es|ed|ing)|bdf)\b/.test(normalized);
  if (delivery && billing) return 'delivery-billing';
  const evidence = /\b(ged|preuves?|justificatifs?|evidence|proof|pv|documents?)\b/.test(normalized);
  if ((delivery || /\b(?:del|liv)-/.test(normalized)) && evidence) return 'delivery-evidence';
  if (/\b(cloture|closing)\b/.test(normalized) && /\b(controles?|control|checks?|verifi\w*|review|ecarts?|pca|fae|cut.off)\b/.test(normalized)
    || /\b(rapproch\w*|reconcil\w*)\b/.test(normalized) && /\b(pca|fae|cut.off)\b/.test(normalized)) return 'closure-review';
  if (/\b(competences?|skills?)\b/.test(normalized) && /\b(charges?|workload|capacite|capacity|staffing|affectations?|assignments?)\b/.test(normalized)) return 'skill-workload';
  if (/\b(capacite|capacity|staffing)\b/.test(normalized)) return 'capacity';
  if (/\b(?:audits?|aud-[a-z0-9]+)\b/.test(normalized)) return 'quality-audit';
  return null;
}
