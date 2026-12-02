import {pulseChatIsFollowUp} from '@/lib/business/pulseChatContext';
import {pulseBusinessScope} from '@/lib/business/pulseFinanceAnswer';
import {pulseBillingRegisterKinds, pulseBillingRegisterPageSize, pulseBillingRegisterReply, type PulseBillingRegisterRead} from '@/lib/business/pulseBillingRegisterAnswer';
import {billingRegisterError, readBillingRegisterPage} from '@/lib/finance/billingDocumentRegister';
import type {BillingDraftKind} from '@/lib/finance/billingDraftRead';
import type {PulseSourceContext, PulseSourceOutcome} from './pulseOperationalSources';
import {readPulseScopedProject} from './pulseProjectChainSource';

export async function readPulseBillingRegister(
  context:PulseSourceContext, kinds:readonly BillingDraftKind[], signal?:AbortSignal,
):Promise<PulseSourceOutcome> {
  const {db,input,tenant,allowedModules}=context;
  if (!allowedModules.includes('finance')) return {kind:'denied'};
  const {refs,client,period}=pulseBusinessScope(input);
  if (!refs||!kinds.length||new Set(kinds).size!==kinds.length||kinds.some(kind=>kind!=='bl'&&kind!=='bdf')) return {kind:'invalid'};
  let project:{id:string;code:string}|undefined;
  if (refs.length) {
    const scoped=await readPulseScopedProject(context,{
      FR:'Choisissez un seul projet pour consulter ses BL ou BdF sur la première page lisible du registre.',
      EN:'Choose one project to check its delivery notes or billing requests on the first readable register page.',
    });
    if (scoped.kind!=='project') return scoped;
    project=scoped.project;
  }
  const reads=await Promise.all(kinds.map(async (kind):Promise<PulseBillingRegisterRead>=>{
    // Same exact read RPC and caller session as Facturation. No broader DEMO
    // Founder fallback, service credentials, or direct billing-table query.
    try {
      const request=db.rpc('p6one_billing_document_register' as never,{
        p_tenant:tenant.id,p_kind:kind,p_after:null,p_limit:pulseBillingRegisterPageSize,
      } as never);
      const {data,error}=await (signal?request.abortSignal(signal):request);
      if (error) {
        const state=billingRegisterError(error.code);
        return {kind,result:state==='restricted'||state==='bounded'?state:'unavailable'};
      }
      return {kind,result:'available',page:readBillingRegisterPage(data,kind,pulseBillingRegisterPageSize,null)};
    } catch {
      return {kind,result:'unavailable'};
    }
  }));
  if (reads.every(read=>read.result==='restricted')) return {kind:'denied'};
  return {kind:'reply',reply:pulseBillingRegisterReply({
    language:input.language,organization:tenant.name,tenantSlug:tenant.slug??tenant.id,
    question:input.previousQuestion&&pulseChatIsFollowUp(input.question)&&!pulseBillingRegisterKinds(input.question).length
      ?input.previousQuestion:input.question,
    reads,project,clientId:client??undefined,month:period??undefined,
  })};
}
