import {matchesBillingRegisterScope, type BillingRegisterPage} from '../finance/billingDocumentRegister.ts';
import type {BillingDraftKind} from '../finance/billingDraftRead.ts';
import {formatP6Month} from '../p6-ui/formatters.ts';
import type {PulseBusinessReply} from './pulseFinanceAnswer.ts';

export const pulseBillingRegisterPageSize = 25;
const exampleLimit = 5;

export function pulseBillingRegisterKinds(question: string): BillingDraftKind[] {
  const text=question.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const result: BillingDraftKind[]=[];
  if (/\b(?:bl|bons? de livraison|delivery notes?)\b/.test(text)) result.push('bl');
  if (/\b(?:bdf|bfa|bons? de facturation|billing requests?)\b/.test(text)) result.push('bdf');
  return result;
}

export function pulseExplicitBillingRegisterQuestion(question:string) {
  const normalized=question.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  return /\b(?:registres?|registers?|listes?|lists?|lister|listez)\b/.test(normalized)
    && pulseBillingRegisterKinds(question).length>0;
}

export type PulseBillingRegisterRead =
  {kind:BillingDraftKind;result:'available';page:BillingRegisterPage}
  | {kind:BillingDraftKind;result:'restricted'|'unavailable'|'bounded'};

export function pulseBillingRegisterReply({
  language, organization, tenantSlug, question, reads, project, clientId, month,
}: {
  language:'FR'|'EN'; organization:string; tenantSlug:string; question:string;
  reads:readonly PulseBillingRegisterRead[];
  project?:{id:string;code:string};clientId?:string;month?:string;
}): PulseBusinessReply {
  const english=language==='EN';
  const text=(fr:string,en:string)=>english?en:fr;
  const monthLabel=month?formatP6Month(month+'-01',{locale:english?'en':'fr'}):null;
  const lines=[[
    organization, project?.code, clientId?text('Client sélectionné','Selected customer'):null,
    monthLabel?text('Période de prestation ','Service period ')+monthLabel:null,
  ].filter(Boolean).join(' · ')];
  const links: PulseBusinessReply['links']=[];
  const askedReferences=question.toUpperCase().match(/\b(?:BL|BFA|BDF)-\d{4}-\d{3,}\b/g)??[];
  let visible=0;

  for (const read of reads) {
    const isBL=read.kind==='bl';
    const name=isBL?text('BL · Bons de livraison','BL · Delivery notes'):text('BdF · Bons de facturation','BdF · Billing requests');
    if (read.result!=='available') {
      lines.push(name+' · '+(read.result==='restricted'
        ?text('Accès restreint.','Access is restricted.')
        :read.result==='bounded'
          ?text('La lecture dépasse la limite de vérification des droits.','Reading exceeded the access-check limit.')
          :text('Source indisponible.','Source unavailable.')));
      continue;
    }
    const requested=askedReferences.filter(reference=>isBL===reference.startsWith('BL-'));
    const rows=read.page.rows.filter(row=>(!clientId||row.clientId===clientId)
      &&matchesBillingRegisterScope(row,{projectId:project?.id,month})
      &&(!requested.length||row.reference!==undefined&&requested.includes(row.reference)));
    const issued=rows.filter(row=>row.status==='issued');
    const drafts=rows.filter(row=>row.status==='draft').length;
    const unknown=rows.filter(row=>row.status==='unavailable').length;
    visible+=rows.length;
    const coverage=text(
      `Première page : ${read.page.rows.length} document(s) lu(s) pour votre session, maximum ${pulseBillingRegisterPageSize}.`,
      `First page: ${read.page.rows.length} document(s) read for your session, up to ${pulseBillingRegisterPageSize}.`,
    )+(read.page.nextCursor?text(' D’autres pages sont disponibles.',' More pages are available.'):'');
    lines.push(name+' · '+coverage);
    lines.push(rows.length?text(
      `${rows.length} dans la sélection : ${issued.length} émis, ${drafts} brouillon(s), ${unknown} avec état d’émission indisponible.`,
      `${rows.length} in the selection: ${issued.length} issued, ${drafts} draft(s), ${unknown} with unknown issuance state.`,
    ):text('Aucun document correspondant sur cette page.','No matching document on this page.'));
    if (issued.length) lines.push(text('Références émises : ','Issued references: ')+issued.slice(0,exampleLimit)
      .map(row=>row.reference).join(', ')+(issued.length>exampleLimit?'…':'.'));

    const search=new URLSearchParams({finance_section:isBL?'delivery':'billing-requests'});
    if (project) search.set('finance_project',project.id);
    if (month) search.set('finance_month',month);
    links.push({href:'/'+encodeURIComponent(tenantSlug)+'/finance/facturation?'+search.toString(),label:name});
  }
  if (visible) lines.push(text(
    'Le registre renseigne l’émission selon la source disponible. Cette lecture ne confirme ni l’envoi, ni l’acceptation, ni le paiement.',
    'The register reports issuance from the available source. This reading does not confirm sending, acceptance or payment.',
  ));
  return {status:visible?'answered':'insufficient',answer:lines.join('\n'),links};
}
