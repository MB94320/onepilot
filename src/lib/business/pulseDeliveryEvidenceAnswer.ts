import type { PulseBusinessInput, PulseBusinessReply } from './pulseFinanceAnswer.ts';
import { documentCataloguePath } from './documentReferences.ts';
import type { projectCatalogueEvidence } from '../projects/deliverableDocumentEvidence.ts';
import { billingDeliveryProjectHref } from '../projects/projectBillingDeliveryNavigation.ts';

type Evidence = ReturnType<typeof projectCatalogueEvidence> | { state: 'not-recorded' | 'unavailable' | 'restricted' };

export function pulseDeliverableReference(...messages: (string | undefined)[]) {
  for (const message of messages) {
    const references = [...new Set(message?.toUpperCase().match(/\b(?:DEL|LIV)-[A-Z0-9]+(?:-[A-Z0-9]+)+\b/g) ?? [])];
    if (references.length) return references.length === 1 ? references[0] : false;
  }
  return null;
}

export function pulseDeliveryEvidenceReply(input: {
  language: PulseBusinessInput['language'];
  organization: string;
  tenantSlug: string;
  projectCode: string;
  delivery: { id: string; project_id: string; code: string };
  evidence: { transmission: Evidence; decision: Evidence };
}): PulseBusinessReply {
  const { language, organization, tenantSlug, projectCode, delivery, evidence } = input;
  const english = language === 'EN';
  const lines = [organization + ' · ' + projectCode + ' · ' + delivery.code];
  const links: PulseBusinessReply['links'] = [];
  const deliveryHref = billingDeliveryProjectHref(tenantSlug, delivery);
  if (deliveryHref) links.push({ href: deliveryHref, label: english ? 'Project deliverable' : 'Livrable projet' });
  let confirmed = false;
  for (const kind of ['transmission', 'decision'] as const) {
    const label = kind === 'transmission' ? english ? 'Delivery evidence' : 'Preuve de transmission'
      : english ? 'Customer decision evidence' : 'Preuve de décision client';
    const proof = evidence[kind];
    if (proof.state !== 'verified') {
      const status = {
        'not-recorded': english ? 'No cataloguable evidence reference is recorded.' : 'Aucune référence de preuve exploitable dans le catalogue.',
        unmatched: english ? 'No exact match in the readable records.' : 'Aucune correspondance exacte dans les fiches lisibles.',
        ambiguous: english ? 'Several readable records share this reference.' : 'Plusieurs fiches lisibles portent cette référence.',
        unavailable: english ? 'The catalogue source is unavailable.' : 'La source du catalogue est indisponible.',
        restricted: english ? 'Catalogue access is restricted.' : 'L’accès au catalogue est restreint.',
      }[proof.state];
      lines.push(label + ' · ' + status);
      continue;
    }
    const { document } = proof;
    confirmed = true;
    const file = document.fileReferenced
      ? english ? 'a file is referenced in the record' : 'un fichier est référencé dans la fiche'
      : english ? 'the record has no file reference' : 'la fiche ne comporte aucune référence de fichier';
    lines.push(label + ' · ' + document.code + ' · ' + document.title + ' (' + file + ').');
    const href = documentCataloguePath(tenantSlug, document.id);
    if (!links.some(link => link.href === href)) links.push({ href, label: document.code });
  }
  if (confirmed) lines.push(english
    ? 'The catalogue match establishes the document record. The version sent to the customer and its contents still need verification.'
    : 'La correspondance confirme la fiche du catalogue. La version transmise au client et son contenu restent à vérifier.');
  return { status: confirmed ? 'answered' : 'insufficient', answer: lines.join('\n'), links };
}
