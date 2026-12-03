import type { PulseBusinessInput, PulseBusinessReply } from './pulseFinanceAnswer.ts';
import { auditRecordHref } from '../projects/auditWorkspaceNavigation.ts';

const sampleSize = 3;
export const pulseAuditLimit = sampleSize + 1;

export function pulseAuditReference(question: string, previousQuestion?: string) {
  for (const message of [question, previousQuestion]) {
    const references = [...new Set(message?.toUpperCase().match(/\bAUD-[A-Z0-9]+(?:-[A-Z0-9]+)+\b/g) ?? [])];
    if (references.length) return references.length === 1 ? references[0] : false;
  }
  return null;
}

export type PulseAuditRecord = {
  id: string;
  audit_number: string;
  audit_title: string | null;
  audit_date: string | null;
  status: string | null;
};

const statuses: Record<string, { FR: string; EN: string }> = {
  planned: { FR: 'Planifié', EN: 'Planned' },
  draft: { FR: 'Brouillon', EN: 'Draft' },
  in_progress: { FR: 'En cours', EN: 'In progress' },
  completed: { FR: 'Terminé', EN: 'Completed' },
  cancelled: { FR: 'Annulé', EN: 'Cancelled' },
};

export function pulseAuditReply(input: {
  language: PulseBusinessInput['language'];
  organization: string;
  tenantSlug: string;
  project: { id: string; code: string };
  period: string | null;
  reference: string | null;
  rows: readonly PulseAuditRecord[];
}): PulseBusinessReply {
  const { language, organization, tenantSlug, project, period, reference, rows } = input;
  const en = language === 'EN';
  const heading = [organization, project.code, period, reference].filter(Boolean).join(' · ');
  const query = new URLSearchParams({ pageView: 'register', projectId: project.id });
  if (reference) query.set('scopeSearch', reference);
  if (period) {
    const end = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate();
    query.set('scopeFrom', period + '-01');
    query.set('scopeTo', period + '-' + end);
  }
  const links = [{
    href: '/' + encodeURIComponent(tenantSlug) + '/qualite/audit?' + query,
    label: en ? 'Audit register' : 'Registre des audits',
  }];
  if (!rows.length) return { status: 'insufficient', answer: heading + '\n' + (en
    ? 'No readable audit matches this selection. Check the project, reference and period in the register.'
    : 'Aucun audit lisible ne correspond à cette sélection. Vérifiez le projet, la référence et la période dans le registre.'), links };
  const visible = rows.slice(0, sampleSize);
  const items = visible.map(audit => {
    links.push({ href: auditRecordHref(tenantSlug, audit.id, undefined, undefined, project.id), label: audit.audit_number });
    const status = statuses[audit.status ?? '']?.[language] ?? (en ? 'Status unavailable' : 'Statut indisponible');
    return [audit.audit_number, audit.audit_title, audit.audit_date, status].filter(Boolean).join(' · ');
  });
  const coverage = rows.length > sampleSize
    ? en ? 'Three latest readable audits shown. Open the register for the remaining records.'
      : 'Les trois derniers audits lisibles sont affichés. Consultez le registre pour les autres fiches.'
    : en ? 'Audits readable in this selection.' : 'Audits lisibles dans cette sélection.';
  return { status: 'answered', answer: [heading, coverage, ...items].join('\n'), links };
}
