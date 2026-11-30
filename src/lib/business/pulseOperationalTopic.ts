export function pulseOperationalTopic(question: string) {
  const normalized = question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (/\b(risques?|risks?)\b/.test(normalized)) return 'risks';
  if (/\b(capacite|capacity|staffing)\b/.test(normalized)) return 'capacity';
  return null;
}
