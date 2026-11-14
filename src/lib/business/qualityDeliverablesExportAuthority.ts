import {exportDeniedMessage} from '../p6-ui/exportAuthorization.ts';

export type QualityDeliverablesAuthorityAction='read'|'export';
type QualityContext={tenants:readonly {id:string;slug:string|null}[];allowedModules:readonly string[]}|null;
type GuardInput={orgId:string;module:'quality';submodule:'quality.deliverables';action:'view'|'export';authorizeMembershipRoles:false};

export async function qualityDeliverablesAuthority(reference:string,action:QualityDeliverablesAuthorityAction,dependencies:{
 context:(reference:string)=>Promise<QualityContext>;
 decide:(organizationId:string,permission:'READ'|'EXPORT')=>PromiseLike<{data:unknown;error:unknown}>;
 guard:(input:GuardInput)=>PromiseLike<unknown>;
}){
 const context=await dependencies.context(reference);
 if(!context)throw Error('AUTH_REQUIRED');
 const tenant=context.tenants.find(({id,slug})=>id===reference||slug===reference);
 if(!tenant||!context.allowedModules.includes('quality'))throw Error('QUALITY_READ_DENIED');
 const read=await dependencies.decide(tenant.id,'READ');
 if(read.error||typeof read.data!=='boolean')throw Error('QUALITY_AUTHORITY_UNAVAILABLE');
 if(!read.data)throw Error('QUALITY_READ_DENIED');
 await dependencies.guard({orgId:tenant.id,module:'quality',submodule:'quality.deliverables',action:'view',authorizeMembershipRoles:false});
 if(action==='read')return {canRead:true,canExport:false};
 const exported=await dependencies.decide(tenant.id,'EXPORT');
 if(exported.error||typeof exported.data!=='boolean')throw Error('QUALITY_AUTHORITY_UNAVAILABLE');
 if(!exported.data)throw Error('QUALITY_EXPORT_DENIED');
 await dependencies.guard({orgId:tenant.id,module:'quality',submodule:'quality.deliverables',action:'export',authorizeMembershipRoles:false});
 return {canRead:true,canExport:true};
}

const unavailable='Vérification des droits Qualité indisponible. Réessayez.';
export async function requestQualityDeliverablesAuthority(reference:string,action:QualityDeliverablesAuthorityAction,request:typeof fetch=fetch){
 const response=await request(`/api/organizations/${encodeURIComponent(reference)}/quality/deliverables-authority?action=${action}`,{
  cache:'no-store',credentials:'same-origin',
 }).catch(()=>{throw Error(unavailable);});
 if(!response.ok)throw Error(response.status===401?'Connexion requise.':response.status===403?
  (action==='export'?exportDeniedMessage:'Lecture Qualité non autorisée dans ce périmètre.'):unavailable);
 const value:unknown=await response.json().catch(()=>null);
 if(!value||typeof value!=='object'||!('canRead' in value)||value.canRead!==true||
  !('canExport' in value)||typeof value.canExport!=='boolean'||(action==='export'&&value.canExport!==true))throw Error(unavailable);
 return true;
}
