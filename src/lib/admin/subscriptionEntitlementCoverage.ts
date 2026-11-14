export type AdminSubscriptionEntitlementCoverage={
 state:'aligned'|'drift'|'unavailable';
 planModules:string[];
 canonicalModules:string[];
 missingFromCanonical:string[];
 unexpectedInCanonical:string[];
};

function moduleEntitlement(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const match=value.trim().toLowerCase().match(/^module[.:]([a-z0-9_-]+)$/);
 return match?`module.${match[1]}`:null;
}

function moduleSet(value:unknown):string[]|null{
 if(!Array.isArray(value))return null;
 return [...new Set(value.map(moduleEntitlement).filter((key):key is string=>Boolean(key)))].sort();
}

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

/** Returns a canonical source only when it belongs to the exact displayed plan
 * version. A concurrent plan switch therefore degrades to unavailable. */
export function adminSubscriptionEntitlementSource(
 displayedPlanVersionId:unknown,
 canonicalPlanVersionId:unknown,
 canonicalEntitlements:readonly string[]|null,
):readonly string[]|null{
 const displayed=typeof displayedPlanVersionId==='string'&&uuid.test(displayedPlanVersionId)?displayedPlanVersionId.toLowerCase():null;
 const canonical=typeof canonicalPlanVersionId==='string'&&uuid.test(canonicalPlanVersionId)?canonicalPlanVersionId.toLowerCase():null;
 return displayed&&canonical&&displayed===canonical&&canonicalEntitlements?canonicalEntitlements:null;
}

/** Reconciles two already-authorized plan sources for presentation only.
 * It never enables a capability: the server authorization contract remains authoritative. */
export function adminSubscriptionEntitlementCoverage(
 planEntitlements:unknown,
 canonicalEntitlements:readonly string[]|null,
):AdminSubscriptionEntitlementCoverage{
 const planModules=moduleSet(planEntitlements);
 const canonicalModules=moduleSet(canonicalEntitlements);
 if(!planModules||!canonicalModules)return {state:'unavailable',planModules:planModules??[],canonicalModules:canonicalModules??[],missingFromCanonical:[],unexpectedInCanonical:[]};
 const canonical=new Set(canonicalModules),plan=new Set(planModules);
 const missingFromCanonical=planModules.filter(key=>!canonical.has(key));
 const unexpectedInCanonical=canonicalModules.filter(key=>!plan.has(key));
 return {state:missingFromCanonical.length||unexpectedInCanonical.length?'drift':'aligned',planModules,canonicalModules,missingFromCanonical,unexpectedInCanonical};
}
