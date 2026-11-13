export type PilotageAuthority = {canRead:true;canWrite:boolean;canExport:boolean};
export type PilotageAuthorityScope='dashboard'|'reports'|'objectives';
export type PilotageAuthorityAction='read'|'write'|'export';

type Context={tenants:readonly {id:string;slug:string|null}[];allowedModules:readonly string[]}|null;
type Permission='WRITE'|'EXPORT';

/** Resolve the canonical Pilotage tenant before evaluating independent action
 * permissions. READ never implies WRITE or EXPORT. */
export async function pilotageReadAuthority(reference:string,contextReader:(reference:string)=>Promise<Context>){
 const context=await contextReader(reference).catch(error=>{
  if(error instanceof Error&&error.message==='TENANT_DENIED')throw Error('PILOTAGE_READ_DENIED');
  throw error;
 });
 if(!context)throw Error('AUTH_REQUIRED');
 const tenant=context.tenants.find(item=>item.id===reference||item.slug===reference);
 if(!tenant||!context.allowedModules.includes('pilotage'))throw Error('PILOTAGE_READ_DENIED');
 return {canRead:true as const,organizationId:tenant.id};
}

export async function pilotageAuthority(reference:string,deps:{
 context:(reference:string)=>Promise<Context>;
 decide:(organizationId:string,permission:Permission)=>Promise<{data:unknown;error:unknown}>;
}):Promise<PilotageAuthority>{
 const {organizationId}=await pilotageReadAuthority(reference,deps.context);
 const [write,exportDecision]=await Promise.all([deps.decide(organizationId,'WRITE'),deps.decide(organizationId,'EXPORT')]);
 if(write.error||exportDecision.error)throw Error('PILOTAGE_AUTHORITY_UNAVAILABLE');
 return {canRead:true,canWrite:write.data===true,canExport:exportDecision.data===true};
}

export async function requestPilotageAuthority(reference:string,scope:PilotageAuthorityScope,action?:PilotageAuthorityAction,request:typeof fetch=fetch){
 const query=new URLSearchParams({scope});
 if(action)query.set('action',action);
 const suffix=`?${query.toString()}`;
 const response=await request(`/api/organizations/${encodeURIComponent(reference)}/pilotage/authority${suffix}`,{cache:'no-store',credentials:'same-origin'});
 if(!response.ok)throw Error(response.status===401?'Connexion requise.':response.status===403?action==='write'?'Modification Pilotage non autorisée dans ce périmètre.':'Export Pilotage non autorisé dans ce périmètre.':'Vérification des droits Pilotage indisponible. Réessayez.');
 const value=await response.json() as Partial<PilotageAuthority>;
 if(value.canRead!==true||typeof value.canWrite!=='boolean'||typeof value.canExport!=='boolean')throw Error('Vérification des droits Pilotage indisponible. Réessayez.');
 return value as PilotageAuthority;
}
