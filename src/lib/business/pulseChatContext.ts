import {assistantSelection} from './assistantTopics.ts';

const topics = [
  ['finance', 'finance-collection', /\b(recouvrement|creances?|impayes?|receivables|collections?|encaissements?|payments?)\b/],
  ['finance', 'finance-billing', /\b(facturation|factures?|fae|pca|cut.off|invoic(?:e|es|ing)|unbilled revenue|deferred revenue)\b/],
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

export function pulseChatIsFollowUp(question: string) {
  const normalized = question.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  return /^(?:et|and|aussi|also|what about|pour|for|sur|in|idem|same|qu['’]en est-il)\b/.test(normalized)
    || /^(?:en|au) (?:ce mois|mois|\d{4}|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\b/.test(normalized)
    || /^(?:(?:ce mois(?:-ci)?|mois (?:dernier|prochain)|(?:this|last|next) month)|\d{4}-(?:0[1-9]|1[0-2]))[.!?]?$/.test(normalized);
}

export function pulseChatSources(
  question: string,
  orgId: string,
  allowedModules: readonly string[],
  fallback?: PulseChatTopic | readonly PulseChatTopic[],
  scope?: { project?:string|null; client?:string|null },
) {
  const normalized = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const matching = new Map<string,string>();
  for (const [domain,intent,pattern] of topics) {
    if (!matching.has(domain) && pattern.test(normalized)) matching.set(domain,intent);
  }
  if (!matching.size && fallback && pulseChatIsFollowUp(question)) {
    const previous:readonly PulseChatTopic[] = "domain" in fallback ? [fallback] : fallback;
    for (const {domain,intent} of previous) matching.set(domain,intent);
  }

  const links = new Map<string,{label:string;href:string}>();
  const matchedTopics:PulseChatTopic[]=[];
  const tenantFinancePath="/"+encodeURIComponent(orgId)+"/finance/";
  for (const [domain,intent] of matching) {
    const source = assistantSelection(domain,intent,orgId,allowedModules);
    if (!source.domain || !source.intent) continue;
    matchedTopics.push({domain,intent});
    for (const link of source.links) {
      if (!scope || !link.href.startsWith(tenantFinancePath)) {
        links.set(link.href,link);
        continue;
      }
      const [path,query]=link.href.split("?");
      const params=new URLSearchParams(query);
      if (scope.project) params.set("finance_project",scope.project);
      if (scope.client) params.set("finance_client",scope.client);
      const search=params.toString();
      const href=search?path+"?"+search:path;
      links.set(href,{label:link.label,href});
    }
  }
  const topic=matchedTopics[0];
  return topic ? {topic, topics:matchedTopics, links:[...links.values()]} : null;
}


const projectReferencePattern = /\bPRJ-[A-Z0-9]+(?:-[A-Z0-9]+)+\b/gi;

export function pulseChatProjectReferences(question: string) {
  return question.match(projectReferencePattern)?.map(reference=>reference.toUpperCase()) ?? [];
}

export function pulseChatPortfolioRequested(question: string) {
  const normalized=question.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
  return /(?:tous (?:les )?projets|tous projets confondus|all projects|entire portfolio|portefeuille complet)/.test(normalized);
}

type ReplaySelection = {domain?:string; project?:string; client?:string; period?:string; scope?:string};

/** Preserve the explicit target of this turn for later deterministic requests.
 * The selected tenant and effective rights still come from the server session. */
export function pulseChatReplaySelection(question: string, context: ReplaySelection) {
  const references=pulseChatProjectReferences(question);
  if (references.length && references.length<=6 && new Set(references).size===references.length) {
    return {...context,scope:references.length===1?"project":"projects",project:references.join(",")};
  }
  if (!references.length && pulseChatPortfolioRequested(question)) {
    const {domain,period}=context;
    return {...(domain&&{domain}),...(period&&{period}),scope:"portfolio"};
  }
  return context;
}

export function pulseChatProjectReference(question: string) {
  return pulseChatProjectReferences(question)[0] ?? null;
}
