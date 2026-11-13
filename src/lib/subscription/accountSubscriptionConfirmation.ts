import type {CanonicalSubscription} from './canonicalSubscription';

export type SubscriptionOperation = 'CHANGE_PLAN'|'CHANGE_CYCLE'|'CANCEL_AT_PERIOD_END'|'REACTIVATE';
type SubscriptionReceipt = {
 subscriptionId:string; operation:SubscriptionOperation; planCode:string; billingCycle:string; status:string;
};

export function accountSubscriptionReceipt(value:unknown,operation:SubscriptionOperation,previousId:string):SubscriptionReceipt|null {
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const row=value as Record<string,unknown>;
 const {subscription_id,plan_key,billing_cycle,status}=row;
 if(row.operation!==operation||typeof subscription_id!=='string'||!subscription_id.trim()||subscription_id===previousId||
   typeof plan_key!=='string'||!plan_key.trim()||
   (billing_cycle!=='monthly'&&billing_cycle!=='annual'&&billing_cycle!=='manual')||
   typeof status!=='string'||!status.trim())return null;
 if(operation==='CANCEL_AT_PERIOD_END'&&status!=='cancel_at_period_end')return null;
 if(operation==='REACTIVATE'&&status!=='active')return null;
 return {subscriptionId:subscription_id,operation,planCode:plan_key,billingCycle:billing_cycle,status};
}

export function accountSubscriptionConfirmed(
 receipt:SubscriptionReceipt,
 observed:CanonicalSubscription,
 expected:{organizationId:string;planVersionId:string|null;billingCycle:string|null},
) {
 return observed.tenantId===expected.organizationId&&observed.subscriptionId===receipt.subscriptionId&&
  observed.planCode===receipt.planCode&&observed.billingCycle===receipt.billingCycle&&observed.status===receipt.status&&
  observed.planVersionId===expected.planVersionId&&observed.billingCycle===expected.billingCycle;
}
