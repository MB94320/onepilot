export function pulseOperationalTopic(question: string) {
  const normalized = question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const risks = /\b(risques?|risks?)\b/.test(normalized);
  if (risks && /\b(commandes?|orders?)\b/.test(normalized) && /\b(projets?|projects?|prj-)/.test(normalized)) return 'project-chain';
  if (risks) return 'risks';
  const delivery = /\b(livraisons?|livrables?|deliver(?:y|ies|ables?)|bl)\b/.test(normalized);
  const billing = /\b(factur(?:e|es|ation|e[es]?|er)|bill(?:ing|ed)|invoic(?:e|es|ed|ing)|bdf)\b/.test(normalized);
  if (delivery && billing) return 'delivery-billing';
  if (/\b(capacite|capacity|staffing)\b/.test(normalized)) return 'capacity';
  return null;
}
