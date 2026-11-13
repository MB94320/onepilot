const canonicalId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type TenantReference={id:string;slug:string|null};

export function commerceAvvHref(orgId:string,opportunityId:unknown){
 if(!orgId||typeof opportunityId!=='string'||!canonicalId.test(opportunityId))return null;
 return `/${encodeURIComponent(orgId)}/commerce/workflow?avvOpportunityId=${encodeURIComponent(opportunityId.toLowerCase())}`;
}

export function avvProjectHref(orgId:string,projectId:unknown,activeTenant:TenantReference|null,allowedModules:readonly string[]){
 if(!orgId||!activeTenant||(activeTenant.id!==orgId&&activeTenant.slug!==orgId)||!allowedModules.includes('projects')||typeof projectId!=='string'||!canonicalId.test(projectId))return null;
 return `/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId.toLowerCase())}`;
}
