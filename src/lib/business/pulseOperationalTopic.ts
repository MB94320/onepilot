export function pulseOperationalTopic(question: string) {
  const normalized = question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const risks = /\b(risques?|risks?)\b/.test(normalized);
  if (risks && /\b(commandes?|orders?)\b/.test(normalized) && /\b(projets?|projects?|prj-)/.test(normalized)) return 'project-chain';
  if (risks) return 'risks';
  if (/\b(capacite|capacity|staffing)\b/.test(normalized)) return 'capacity';
  return null;
}
