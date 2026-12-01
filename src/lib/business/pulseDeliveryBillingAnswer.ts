import type { PulseBusinessInput, PulseBusinessReply } from './pulseFinanceAnswer.ts';
import { billingDeliveryProjectHref } from '../projects/projectBillingDeliveryNavigation.ts';
import { formatP6Month } from '../p6-ui/formatters.ts';

type ReadState = 'restricted' | 'unavailable';
type Delivery = {
  id: string;
  code: string;
  project_id: string;
  actual_delivery_date: string | null;
  accepted_date: string | null;
  acceptance_decision: string | null;
};

export function pulseDeliveryBillingReply(input: {
  language: PulseBusinessInput['language'];
  organization: string;
  tenantSlug: string;
  project: { id: string; code: string; name: string };
  period: string | null;
  deliveries: readonly Delivery[] | ReadState;
  billing: PulseBusinessReply | ReadState;
}): PulseBusinessReply {
  const { language, organization, tenantSlug, project, period, deliveries, billing } = input;
  const english = language === 'EN';
  const lines = [organization + ' · ' + project.code + ' · ' + project.name];
  const links: PulseBusinessReply['links'] = [];
  if (typeof deliveries === 'string') {
    lines.push(deliveries === 'restricted'
      ? english ? 'Access to deliveries is restricted.' : 'L’accès aux livraisons est restreint.'
      : english ? 'The delivery source is unavailable.' : 'La source des livraisons est indisponible.');
  } else {
    const sent = deliveries.filter(row => row.actual_delivery_date);
    const accepted = sent.filter(row => row.acceptance_decision === 'accepted' && row.accepted_date);
    const reserves = sent.filter(row => row.acceptance_decision === 'accepted_with_reserve' && row.accepted_date);
    const month = period ? formatP6Month(period + '-01', { locale: english ? 'en' : 'fr' }) : null;
    const deliveryHeading = month
      ? (english ? 'Actual delivery dates in ' : 'Dates de livraison effective en ') + month
      : english ? 'Readable delivery records' : 'Livrables lisibles';
    lines.push(deliveryHeading + ' · ' + (sent.length
      ? english ? `${sent.length} recorded deliveries, including ${accepted.length} accepted and ${reserves.length} accepted with reservations.`
        : `${sent.length} livraison(s) enregistrée(s), dont ${accepted.length} acceptée(s) et ${reserves.length} acceptée(s) avec réserves.`
      : english ? 'No readable record has a recorded delivery date in this selection.' : 'Aucune ligne lisible ne porte de date de livraison effective dans cette sélection.'));
    links.push({
      href: '/' + encodeURIComponent(tenantSlug) + '/projects/' + encodeURIComponent(project.id) + '?view=quality',
      label: english ? 'Project deliveries' : 'Livrables projet',
    });
    for (const delivery of sent.slice(0, 3)) {
      const href = billingDeliveryProjectHref(tenantSlug, delivery);
      if (href) links.push({ href, label: delivery.code });
    }
  }

  if (typeof billing === 'object') {
    lines.push(billing.answer);
    links.push(...billing.links);
    if (billing.status === 'answered' && typeof deliveries !== 'string' && deliveries.some(row => row.actual_delivery_date)) {
      lines.push(english
        ? 'Delivery dates and financial reporting periods are separate. These sources do not establish which delivery an invoice covers.'
        : 'Les dates de livraison et les périodes financières sont distinctes. Ces sources ne prouvent pas quel livrable est couvert par une facture.');
    }
  } else {
    lines.push(billing === 'restricted'
      ? english ? 'Access to billing is restricted.' : 'L’accès à la facturation est restreint.'
      : english ? 'The billing source is unavailable.' : 'La source de facturation est indisponible.');
  }
  const hasEvidence = typeof deliveries !== 'string' && deliveries.some(row => row.actual_delivery_date)
    || typeof billing === 'object' && billing.status === 'answered';
  return { status: hasEvidence ? 'answered' : 'insufficient', answer: lines.join('\n'), links };
}
