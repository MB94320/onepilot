import "server-only";
import {createHmac,timingSafeEqual} from "node:crypto";

type BillingCycle = "monthly" | "annual";
type PriceLink = {planVersionId:string;cycle:BillingCycle};

export type VerifiedProviderSubscriptionChange = {
 organizationId:string;
 subscriptionId:string;
 providerContractId:string;
 providerEventId:string;
 occurredAt:string;
 previousPlanVersionId:string;
 previousCycle:BillingCycle;
 nextPlanVersionId:string;
 nextCycle:BillingCycle;
};

type RecipeChannel = {
 signingKey:Uint8Array;
 providerAccountId:string;
 providerCustomerId:string;
 providerContractId:string;
 organizationId:string;
 subscriptionId:string;
 prices:Readonly<Record<string,PriceLink>>;
 apply:(change:VerifiedProviderSubscriptionChange)=>Promise<unknown>;
};

const recipeAccount=/^acct_p6one_fixture_[a-z0-9_]{1,60}$/;
const recipeCustomer=/^cus_p6one_fixture_[a-z0-9_]{1,60}$/;
const recipeContract=/^sub_p6one_fixture_[a-z0-9_]{1,60}$/;
const recipeEvent=/^evt_p6one_fixture_[a-z0-9_]{1,60}$/;
const recipePrice=/^price_p6one_fixture_[a-z0-9_]{1,60}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const record=(value:unknown):Record<string,unknown>|null=>
 value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;

function verifySignature(raw:Uint8Array,header:string,signingKey:Uint8Array,now:number) {
 if(raw.length===0||raw.length>65536||header.length>1024)return null;
 const fields=header.split(",").map(field=>field.trim());
 const timestamps=fields.filter(field=>field.startsWith("t=")).map(field=>field.slice(2));
 const signatures=fields.filter(field=>field.startsWith("v1=")).map(field=>field.slice(3));
 if(timestamps.length!==1||!/^\d{10}$/.test(timestamps[0])||signatures.length===0||signatures.length>8)return null;
 const sentAt=Number(timestamps[0]);
 if(!Number.isFinite(now)||Math.abs(sentAt-now)>300)return null;
 const digest=createHmac("sha256",signingKey).update(timestamps[0]+".").update(raw).digest();
 return signatures.some(value=>/^[a-f0-9]{64}$/i.test(value)&&timingSafeEqual(digest,Buffer.from(value,"hex")))?sentAt:null;
}

function readPrice(items:unknown,prices:RecipeChannel["prices"]):PriceLink|null {
 const data=record(items)?.data;
 if(!Array.isArray(data)||data.length!==1)return null;
 const item=record(data[0]);
 const price=record(item?.price);
 const interval=record(price?.recurring)?.interval;
 if(typeof price?.id!=="string"||!recipePrice.test(price.id)||!Object.hasOwn(prices,price.id))return null;
 const cycle=interval==="month"?"monthly":interval==="year"?"annual":null;
 const linked=prices[price.id];
 return cycle&&item?.quantity===1&&linked?.cycle===cycle&&uuid.test(linked.planVersionId)?linked:null;
}

/** Enveloppe simulée. La liaison et le transport proviennent exclusivement du banc de recette. */
export async function ingestProviderSubscriptionRecipe(
 raw:Uint8Array,header:string,channel:RecipeChannel,now=Math.floor(Date.now()/1000),
) {
 if(channel.signingKey.length<32||!recipeAccount.test(channel.providerAccountId)
  ||!recipeCustomer.test(channel.providerCustomerId)||!recipeContract.test(channel.providerContractId)
  ||!uuid.test(channel.organizationId)||!uuid.test(channel.subscriptionId))return {status:"unconfigured"} as const;
 const sentAt=verifySignature(raw,header,channel.signingKey,now);
 if(sentAt===null)return {status:"invalid_signature"} as const;
 let parsed:unknown;
 try {
  parsed=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
 } catch {
  return {status:"invalid_event"} as const;
 }
 const event=record(parsed);
 const data=record(event?.data);
 const contract=record(data?.object);
 const before=record(data?.previous_attributes);
 if(event?.object!=="event"||event.type!=="customer.subscription.updated"||event.livemode!==false
  ||typeof event.id!=="string"||!recipeEvent.test(event.id)||typeof event.created!=="number"
  ||!Number.isSafeInteger(event.created)||event.created<=0||event.created>sentAt||event.created>now
  ||contract?.object!=="subscription"||contract.livemode!==false)return {status:"invalid_event"} as const;
 if(event.account!==channel.providerAccountId||contract.customer!==channel.providerCustomerId
  ||contract.id!==channel.providerContractId)return {status:"unmatched_contract"} as const;
 const previous=readPrice(before?.items,channel.prices);
 const next=readPrice(contract.items,channel.prices);
 if(!previous||!next||(previous.planVersionId===next.planVersionId&&previous.cycle===next.cycle))
  return {status:"invalid_change"} as const;

 const receipt=record(await channel.apply({
  organizationId:channel.organizationId,subscriptionId:channel.subscriptionId,
  providerContractId:channel.providerContractId,providerEventId:event.id,occurredAt:new Date(event.created*1000).toISOString(),
  previousPlanVersionId:previous.planVersionId,previousCycle:previous.cycle,
  nextPlanVersionId:next.planVersionId,nextCycle:next.cycle,
 }));
 return receipt?.organization_id===channel.organizationId&&receipt.subscription_id===channel.subscriptionId
  &&typeof receipt.applied==="boolean"?{status:"accepted",applied:receipt.applied} as const:{status:"unverified_receipt"} as const;
}
