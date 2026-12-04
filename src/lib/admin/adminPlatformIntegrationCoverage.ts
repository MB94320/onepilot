export const platformSubscriptionCoverageLimit=250;

type SourceCounts={manual:number;migrated:number;stripeReference:number;unknown:number};
export type AdminPlatformIntegrationCoverage=
 | {state:"unavailable"}
 | {state:"ready";counts:SourceCounts;observed:number;total:number};

/** Project only contract-origin counts, retaining the size of the observed page. */
export function projectPlatformSubscriptionCoverage(data:unknown,count:unknown):AdminPlatformIntegrationCoverage{
 if(!Array.isArray(data)||typeof count!=="number"||!Number.isSafeInteger(count)||count<0||
   data.length>Math.min(platformSubscriptionCoverageLimit,count)||(data.length===0&&count!==0))
  return {state:"unavailable"};
 const counts:SourceCounts={manual:0,migrated:0,stripeReference:0,unknown:0};
 for(const raw of data){
  if(!raw||typeof raw!=="object"||!("source" in raw)||typeof raw.source!=="string"||!raw.source.trim())
   return {state:"unavailable"};
  switch(raw.source){
   case "manual_admin":counts.manual++;break;
   case "migration":counts.migrated++;break;
   case "stripe_future":counts.stripeReference++;break;
   default:counts.unknown++;
  }
 }
 return {state:"ready",counts,observed:data.length,total:count};
}
export type AdminPlatformIntegrationRuntime = {
 authAssurance:"aal2";
 deployment:"ovh_demo"|"unclassified";
 publicDemoUrl:"https://demo.p6one.com"|null;
};

export type AdminPlatformDependencyState="available"|"empty"|"unavailable";
export type AdminPlatformIntegrationCheck={
 checkedAt:string;
 auth:"available";
 subscriptions:AdminPlatformDependencyState;
 catalogue:AdminPlatformDependencyState;
};
