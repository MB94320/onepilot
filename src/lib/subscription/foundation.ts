/** Commercial rules only: never an authorization or payment source. Prices come from subscribed DB versions. */
export const planCodes=['start','solo','pro','business-360','enterprise'] as const;
export type PlanCode=typeof planCodes[number];
export const startOffer = { monthlyTtcCents: 990, currency: 'EUR', activeProjectLimit: 3 } as const;

export function activeProjectLimit(plan: string): number | null {
 if (plan === 'start') return startOffer.activeProjectLimit;
 return plan === 'solo' ? 10 : null;
}

export function hasIncludedAi(plan: PlanCode) {
 return plan !== 'start' && plan !== 'solo';
}
export type BillingCycle='monthly'|'annual'|'manual';
export type SubscriptionState='trialing'|'active'|'past_due'|'suspended'|'cancel_at_period_end'|'cancelled'|'expired';
export type EligibilityStatus='PENDING'|'VERIFIED'|'REJECTED'|'EXPIRED'|'REVOKED';
export type PlanVersion={id:string;planCode:PlanCode;version:number;monthly:number|null;annual:number|null;seats:number;trialDays:number;entitlements:readonly string[];benefits:readonly string[];effectiveFrom:string;effectiveTo:string|null};
export const educationProposal={planCode:'solo',eligibility:'EDUCATION',offerKey:'EDUCATION_PRICE',monthlyCents:799,currency:'EUR',status:'DRAFT',productionEnabled:false} as const;
export function priceLabel(value:number|null,cycle:BillingCycle){return value===null?'Sur devis':new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:cycle==='monthly'?2:0,maximumFractionDigits:2}).format(value)+(cycle==='monthly'?' / mois':cycle==='annual'?' / an':'');}
export function trialEnd(startsAt:string,days=15){if(!Number.isInteger(days)||days<0||days>365||!Number.isFinite(Date.parse(startsAt)))throw Error('VALIDATION_ERROR');return new Date(Date.parse(startsAt)+days*86400000).toISOString();}
export function seatAccounting(limit:number,userIds:readonly string[],invitations:readonly {email:string;active:boolean;linkedActive:boolean}[]){if(!Number.isInteger(limit)||limit<1)throw Error('VALIDATION_ERROR');const used=new Set(userIds).size;const reserved=new Set(invitations.filter(i=>i.active&&!i.linkedActive).map(i=>i.email.trim().toLowerCase())).size;return {limit,used,reserved,available:Math.max(limit-used-reserved,0),overCapacity:used+reserved>limit};}
export function planChangeRule(from:PlanCode,to:PlanCode,used:number,reserved:number,targetLimit:number,periodEnd:string|null,now=Date.now()){
 if(!planCodes.includes(from)||!planCodes.includes(to)||[used,reserved,targetLimit].some(n=>!Number.isInteger(n)||n<0))throw Error('VALIDATION_ERROR');
 if(from===to)return {allowed:false,reason:'SAME_PLAN'} as const;
 if(to==='enterprise')return {allowed:false,reason:'CONTRACT_REQUIRED'} as const;
 if(used+reserved>targetLimit)return {allowed:false,reason:'SEAT_LIMIT'} as const;
 if(planCodes.indexOf(to)>planCodes.indexOf(from))return {allowed:true,timing:'IMMEDIATE',financialProvider:'NOT_CONNECTED'} as const;
 if(!periodEnd||!Number.isFinite(Date.parse(periodEnd))||Date.parse(periodEnd)<=now)return {allowed:false,reason:'PERIOD_END_REQUIRED'} as const;
 return {allowed:true,timing:'SCHEDULED',effectiveAt:periodEnd,financialProvider:'NOT_CONNECTED'} as const;
}
export function eligibilityPricing(status:EligibilityStatus,validUntil:string|null,discountStatus:'DRAFT'|'ACTIVE',now=Date.now()){
 return {eligible:status==='VERIFIED'&&Boolean(validUntil)&&Date.parse(validUntil!)>now&&discountStatus==='ACTIVE',accessRemoved:false,expiryPolicy:'NOTIFY_TRANSITION_STANDARD_RATE'} as const;
}
export function assertCommercialScope(scope:'platform'|'tenant'|'self',activeTenantId:string|null,actorTenantIds:readonly string[],founder:boolean){
 if(scope==='platform'){if(!founder||activeTenantId)throw Error('ROLE_DENIED');return;}
 if(!activeTenantId||(!founder||scope==='self')&&!actorTenantIds.includes(activeTenantId))throw Error('TENANT_DENIED');
}
