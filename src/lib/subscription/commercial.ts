import type { PlanCode } from './foundation.ts';
export type CommercialEntitlement={key:string;enabled:boolean;quota:{commercial_included?:boolean;availability?:string;execution_enabled?:boolean}};
export type CommercialPlan={id:string;plan_code:PlanCode;plan_name:string;version:number;price_monthly:number|null;price_annual:number|null;currency:string;included_seats:number;trial_days:number;benefits:string[];recommended:boolean;quote_only:boolean;pricing:{price_kind:'LAUNCH'|'STANDARD_FUTURE';status:'DRAFT'|'ACTIVE'|'RETIRED';guarantee_months:number;promotion_source:string;conditions_label:string;tax_basis:'TTC'|'HT'|'CONTRACT';pricing_unit:'INDIVIDUAL'|'USER_LICENSE'|'CONTRACT'};entitlements:CommercialEntitlement[]};
export type CommercialFeature={feature_key:string;category:string;fr_label:string;description:string;entitlement_key:string;availability:'AVAILABLE'|'PLANNED'|'CONTRACT';display_order:number;scope_note:string};
export type CommercialCatalogue={plans:CommercialPlan[];features:CommercialFeature[];delivery_note:string;education_offer:{offer_key:string;price_cents:number;currency:string;status:'DRAFT'|'ACTIVE'|'RETIRED';tax_basis:'TTC'}};
/** DB projection only: no independent marketing plan/feature map. IAM still decides actual user operations. */
export function featureCell(plan:Pick<CommercialPlan,'entitlements'>,feature:CommercialFeature){
 const e=plan.entitlements.find(item=>item.key===feature.entitlement_key);
 const allocated=e?.enabled===true||e?.quota.commercial_included===true;
 const executable=allocated&&e?.enabled===true&&feature.availability==='AVAILABLE'&&e.quota.availability!=='PLANNED'&&e.quota.availability!=='CONTRACT'&&e.quota.execution_enabled!==false;
 return {allocated,executable,label:!allocated?(feature.category==='IA'?'—':'Non inclus'):(feature.availability==='PLANNED'||e?.quota.availability==='PLANNED')?'Prévu · non disponible':(feature.availability==='CONTRACT'||e?.quota.availability==='CONTRACT')?'Sur devis · contrat requis':!executable?'Activation à confirmer':'Inclus'};
}
export function aiTier(plan:CommercialPlan){
 const allocated=(key:string)=>plan.entitlements.some(e=>e.key===key&&e.quota.commercial_included===true);
 return allocated('feature.ai_contract')?'Avancée + options — à venir':allocated('feature.ai_advanced')?'Avancée — à venir':allocated('feature.ai_essential')?'Essentielle — à venir':'—';
}
export function guaranteedUntil(start:string){
 const date=new Date(start);if(!Number.isFinite(date.getTime()))throw Error('VALIDATION_ERROR');
 const day=date.getUTCDate();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+12);
 const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();date.setUTCDate(Math.min(day,last));return date.toISOString();
}

/** Keep the commercial status while removing internal programme identifiers. */
export function commercialBenefitLabel(value:string){return value.replace(/\s*[—–]\s*LOT11\b/g,' · non disponible');}
