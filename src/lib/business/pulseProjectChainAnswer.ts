import type { PulseBusinessInput, PulseBusinessReply } from './pulseFinanceAnswer.ts';

type ReadState = 'restricted' | 'unavailable' | 'unconfirmed';

export function pulseProjectChainReply(input: {
  language: PulseBusinessInput['language'];
  organization: string;
  tenantPath: string;
  project: { id: string; code: string; name: string };
  order: { id: string; reference: string } | ReadState;
  risks: PulseBusinessReply | Exclude<ReadState, 'unconfirmed'>;
}): PulseBusinessReply {
  const { language, organization, tenantPath, project, order, risks } = input;
  const english = language === 'EN';
  const lines = [organization + ' · ' + project.code + ' · ' + project.name];
  const links = [{
    href: tenantPath + '/projects/' + encodeURIComponent(project.id),
    label: english ? 'Project record' : 'Fiche projet',
  }];

  if (typeof order === 'object') {
    lines.push((english ? 'Order confirmed in the project handover: ' : 'Commande confirmée dans le dossier de lancement : ') + order.reference + '.');
    links.push({ href: tenantPath + '/commandes/' + encodeURIComponent(order.id), label: order.reference });
  } else {
    lines.push({
      restricted: english ? 'Access to the order is restricted.' : 'L’accès à la commande est restreint.',
      unavailable: english ? 'The order source is unavailable.' : 'La source de la commande est indisponible.',
      unconfirmed: english ? 'The exact order could not be confirmed in the readable records.' : 'La commande exacte n’a pas pu être confirmée dans les lignes lisibles.',
    }[order]);
  }

  if (typeof risks === 'object') {
    lines.push(risks.answer);
    links.push(...risks.links);
  } else {
    lines.push(risks === 'restricted'
      ? english ? 'Access to risks is restricted.' : 'L’accès aux risques est restreint.'
      : english ? 'The risk source is unavailable.' : 'La source des risques est indisponible.');
  }
  return { status: 'answered', answer: lines.join('\n'), links };
}
