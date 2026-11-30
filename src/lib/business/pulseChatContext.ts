import {assistantSelection} from './assistantTopics.ts';

const topics = [
  ['finance', 'finance-collection', /\b(recouvrement|creances?|impayes?|receivables|collections?|encaissements?|payments?)\b/],
  ['finance', 'finance-costs', /\b(couts?|charges? financieres?|costs?|expenses?|depenses?)\b/],
  ['finance', 'finance-margin', /\b(marges?|rentabilite|margins?|profitability|budgets?|et[cc]|eac|finance)\b/],
  ['quality', 'quality-risks', /\b(risques?|risks?)\b/],
  ['quality', 'quality-audit', /\b(audits?)\b/],
  ['quality', 'quality-actions', /\b(actions? correctives?|corrective actions?|capa|qualite|quality)\b/],
  ['skills', 'skill-gaps', /\b(competences?|skills?)\b/],
  ['hr', 'hr-absence', /\b(absences?|leave|vacances|conges?)\b/],
  ['hr', 'hr-capacity', /\b(staffing|capacite|capacity|charge|workload|ressources? humaines?)\b/],
  ['ged', 'ged-review', /\b(revue documentaire|revue des documents|document review|documents en revue)\b/],
  ['ged', 'ged-find', /\b(ged|documents?|bibliotheque|library)\b/],
  ['commerce', 'forecast', /\b(previsions? commerciales?|sales forecasts?)\b/],
  ['commerce', 'pipeline', /\b(pipeline|opportunites?|opportunities|commerce|sales|crm)\b/],
  ['project', 'project-milestones', /\b(jalons?|milestones?|planning|schedule|gantt)\b/],
  ['project', 'project-summary', /\b(projets?|projects?|dossiers?|tasks?|taches?|prj-[a-z0-9-]+)\b/],
  ['pilotage', 'executive-summary', /\b(pilotage|management|dashboard|tableau de bord)\b/],
] as const;

export type PulseChatTopic = {domain: string; intent: string};

export function pulseChatSources(
  question: string,
  orgId: string,
  allowedModules: readonly string[],
  fallback?: PulseChatTopic,
) {
  const normalized = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const matching = new Map<string,string>();
  for (const [domain,intent,pattern] of topics) {
    if (!matching.has(domain) && pattern.test(normalized)) matching.set(domain,intent);
  }
  if (!matching.size && fallback?.domain && fallback.intent &&
      /^(et |aussi |also |and |what about |qu.en est-il )/.test(normalized.trim())) {
    matching.set(fallback.domain,fallback.intent);
  }

  const links = new Map<string,{label:string;href:string}>();
  let topic:PulseChatTopic|undefined;
  for (const [domain,intent] of matching) {
    const source = assistantSelection(domain,intent,orgId,allowedModules);
    if (!source.domain || !source.intent) continue;
    topic ??= {domain,intent};
    for (const link of source.links) links.set(link.href,link);
  }
  return topic ? {topic, links:[...links.values()]} : null;
}

export function pulseChatProjectReference(question: string) {
  return question.match(/\bPRJ-[A-Z0-9]+(?:-[A-Z0-9]+)+\b/i)?.[0].toUpperCase() ?? null;
}
