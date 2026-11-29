import { hasIncludedAi, type PlanCode } from './foundation.ts';
/** Integer EUR micro-units. Input revenue is ACTUAL net HT, not catalogue turnover or TTC. */
export const aiMarginPolicy={targetPercent:5,hardCapPercent:8,pacingPercent:30,pacingDays:7} as const;
function integer(n:number){if(!Number.isSafeInteger(n)||n<0)throw Error('VALIDATION_ERROR');return n;}
export function aiBudget(revenueHtCents:number,plan:PlanCode){
 integer(revenueHtCents);
 if(!hasIncludedAi(plan))return {targetMicros:0,hardCapMicros:0};
 const revenue=BigInt(revenueHtCents)*BigInt(10000);
 const target=Number(revenue*BigInt(5)/BigInt(100)),hard=Number(revenue*BigInt(8)/BigInt(100));
 integer(target);integer(hard);return {targetMicros:target,hardCapMicros:hard};
}
export function licenseAccounting(licensed:number|null,used:number,reserved:number,technicalLimit:number){
 integer(used);integer(reserved);integer(technicalLimit);
 if(licensed!==null&&(integer(licensed)<1||licensed>technicalLimit))throw Error('VALIDATION_ERROR');
 return {licensed,used,reserved,available:licensed===null?null:licensed-used-reserved,technicalLimit,overCapacity:licensed!==null&&used+reserved>licensed};
}
export function contractualAmount(unitCents:number,licensed:number){integer(unitCents);if(integer(licensed)<1)throw Error('VALIDATION_ERROR');const amount=unitCents*licensed;integer(amount);return amount;}
export type QuotaState={tenantId:string;userId:string;subscriptionId:string;periodId:string;startsAt:string;resetAt:string;allocation:number;consumed:number;reserved:number;providerCostMicros:number;reservedCostMicros:number;hardCapMicros:number;last7DaysUsage:number};
export function quotaStage(consumed:number,allocation:number){
 integer(consumed);integer(allocation);
 if(!allocation||consumed>=allocation)return 'blocked';
 const percent=BigInt(consumed)*BigInt(100)/BigInt(allocation);
 return percent<BigInt(60)?'normal':percent<BigInt(80)?'info':percent<BigInt(95)?'warning':'critical';
}
export function quotaDecision(state:QuotaState,request:{units:number;costCeilingMicros:number},now=Date.now()){
 [state.allocation,state.consumed,state.reserved,state.providerCostMicros,state.reservedCostMicros,state.hardCapMicros,state.last7DaysUsage,request.units,request.costCeilingMicros].forEach(integer);
 if(!Number.isFinite(Date.parse(state.startsAt))||!Number.isFinite(Date.parse(state.resetAt))||now<Date.parse(state.startsAt))throw Error('VALIDATION_ERROR');
 if(now>=Date.parse(state.resetAt))return {allowed:false,code:'PERIOD_RESET_REQUIRED',pacing:false} as const;
 const pacing=state.allocation>0&&BigInt(state.last7DaysUsage)*BigInt(100)>BigInt(state.allocation)*BigInt(30);
 if(request.units<1||request.costCeilingMicros<1)return {allowed:false,code:'COST_CEILING_REQUIRED',pacing} as const;
 if(BigInt(state.consumed)+BigInt(state.reserved)+BigInt(request.units)>BigInt(state.allocation))return {allowed:false,code:'QUOTA_EXHAUSTED',pacing} as const;
 if(BigInt(state.providerCostMicros)+BigInt(state.reservedCostMicros)+BigInt(request.costCeilingMicros)>BigInt(state.hardCapMicros))return {allowed:false,code:'AI_BUDGET_EXHAUSTED',pacing} as const;
 return {allowed:true,code:'ALLOW',pacing} as const;
}
/** Must execute under one transaction/atomic lock spanning tenant budget AND user quota. */
export function reserveQuota(state:QuotaState,request:{units:number;costCeilingMicros:number},now=Date.now()){
 const decision=quotaDecision(state,request,now);if(!decision.allowed)throw Error(decision.code);
 return {...state,reserved:state.reserved+request.units,reservedCostMicros:state.reservedCostMicros+request.costCeilingMicros};
}
export function nextMonthlyDate(start:string){
 const date=new Date(start);if(!Number.isFinite(date.getTime()))throw Error('VALIDATION_ERROR');
 const day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+1);
 date.setUTCDate(Math.min(day,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()));return date.toISOString();
}
/** Period rollover is server-owned and creates a NEW ledger period; history is never erased. */
export function renewQuota(state:QuotaState,next:{periodId:string;startsAt:string;allocation:number;hardCapMicros:number},now=Date.now()){
 if(now<Date.parse(state.resetAt)||next.startsAt!==state.resetAt||!next.periodId||next.periodId===state.periodId)throw Error('PERIOD_NOT_DUE');
 integer(next.allocation);integer(next.hardCapMicros);
 // In-flight calls must settle before closing a period.
 if(state.reserved||state.reservedCostMicros)throw Error('INFLIGHT_RESERVATIONS');
 return {...state,...next,resetAt:nextMonthlyDate(next.startsAt),consumed:0,reserved:0,providerCostMicros:0,reservedCostMicros:0,last7DaysUsage:0};
}
export function routeAi(plan:PlanCode,complexAuthorized:boolean,pacing:boolean,essentialTask:boolean){
 if(!hasIncludedAi(plan))throw Error('ENTITLEMENT_DENIED');
 return complexAuthorized&&(!pacing||essentialTask)?'sol':'luna';
}
export type AiUsageLedger={tenantId:string;userId:string;subscriptionId:string;plan:PlanCode;feature:string;agent:string|null;provider:string;model:string;inputTokens:number;cachedInputTokens:number;outputTokens:number;toolCostMicros:number;estimatedProviderCostMicros:number;occurredAt:string;periodId:string;reservationId:string};
export function quotaMessage(plan:PlanCode,resetAt:string){
 const date=new Date(resetAt);if(!Number.isFinite(date.getTime()))throw Error('VALIDATION_ERROR');
 const label=date.toLocaleDateString('fr-FR',{timeZone:'UTC'});
 return plan==='business-360'||plan==='enterprise'?`Votre enveloppe IA avancée incluse est entièrement utilisée. Elle sera renouvelée le ${label}. Pour continuer avant cette date, contactez votre administrateur ou augmentez votre capacité IA.`:`Vous avez utilisé votre enveloppe IA incluse pour cette période. Elle sera renouvelée le ${label}. Vous pourrez de nouveau utiliser l’IA à cette date, ou passer à une offre supérieure si vous avez besoin d’une capacité plus importante.`;
}
export type EconomicMetrics={revenueHtMicros:number|null;paymentFeesMicros:number|null;aiProviderCostMicros:number|null;infraAllocationMicros:number|null;supportCostMicros:number|null};
export function contributionMargin(m:EconomicMetrics){
 const costs=[m.paymentFeesMicros,m.aiProviderCostMicros,m.infraAllocationMicros,m.supportCostMicros];
 if(m.revenueHtMicros===null||costs.some(c=>c===null))return null;
 [m.revenueHtMicros,...costs].forEach(c=>integer(c!));return m.revenueHtMicros-costs.reduce<number>((sum,c)=>sum+c!,0);
}
/** Provider fees remain configurable contracts, never a payment integration or a hardcoded rate. */
export type PaymentCostPolicy={method:'CARD'|'SEPA';processingBasisPoints:number;fixedFeeCents:number;maximumFeeCents:number|null;billingBasisPoints:number;effectiveFrom:string;source:string};
export function paymentCost(amountCents:number,p:PaymentCostPolicy){
 [amountCents,p.processingBasisPoints,p.fixedFeeCents,p.billingBasisPoints].forEach(integer);if(p.maximumFeeCents!==null)integer(p.maximumFeeCents);
 const processing=Number((BigInt(amountCents)*BigInt(p.processingBasisPoints)+BigInt(9999))/BigInt(10000))+p.fixedFeeCents;
 const capped=p.maximumFeeCents===null?processing:Math.min(processing,p.maximumFeeCents);
 return capped+Number((BigInt(amountCents)*BigInt(p.billingBasisPoints)+BigInt(9999))/BigInt(10000));
}
