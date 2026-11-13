const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type TenantReference={id:string;slug:string|null};

export function commerceRecordId(value:unknown){
 return typeof value==='string'&&canonicalId.test(value)?value.toLowerCase():null;
}

export function commercePartyHref(orgId:string,partyId:unknown){
 const id=commerceRecordId(partyId);
 return orgId&&id?`/${encodeURIComponent(orgId)}/commerce/tiers?entityView=organizations&partyId=${id}`:null;
}

export type CommercePartyOpportunity={id:string;code:string;title:string};
export type CommerceOpportunityDetail=CommercePartyOpportunity&{description:string|null;linkedPartyId:string|null;linkedProjectId:string|null};

export function commerceOpportunityHref(orgId:string,opportunityId:unknown){
 const id=commerceRecordId(opportunityId);
 return orgId&&id?`/${encodeURIComponent(orgId)}/commerce/workflow?opportunityId=${id}`:null;
}

export function commerceAvvHref(orgId:string,opportunityId:unknown){
 const id=commerceRecordId(opportunityId);
 return orgId&&id?`/${encodeURIComponent(orgId)}/commerce/workflow?avvOpportunityId=${id}`:null;
}

export function avvProjectHref(orgId:string,projectId:unknown,activeTenant:TenantReference|null,allowedModules:readonly string[]){
 if(!orgId||!activeTenant||(activeTenant.id!==orgId&&activeTenant.slug!==orgId)||!allowedModules.includes('projects')||typeof projectId!=='string'||!canonicalId.test(projectId))return null;
 return `/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId.toLowerCase())}`;
}
