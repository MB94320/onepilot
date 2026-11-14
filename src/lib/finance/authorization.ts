export type FinanceAuthorityScope='overview'|'margins'|'billing'|'cash'|'collections'|'expenses';
export type FinanceAuthorityAction='read'|'write'|'export';
export type FinanceArtifactAuthority={canRead:boolean;canWrite:boolean;canExport:boolean};

type Context={tenants:readonly {id:string;slug:string|null}[];allowedModules:readonly string[]}|null;
type Decision={data:unknown;error:unknown};

export const financeAuthoritySubmodules:Record<FinanceAuthorityScope,string>={
 overview:'finance.overview',margins:'finance.margins',billing:'finance.billing',
 cash:'finance.cash',collections:'finance.collections',expenses:'finance.expenses',
};

export async function financeReadAuthority(reference:string,contextReader:(reference:string)=>Promise<Context>){
 const context=await contextReader(reference).catch(error=>{
  if(error instanceof Error&&error.message==='TENANT_DENIED')throw Error('FINANCE_READ_DENIED');
  throw error;
 });
 if(!context)throw Error('AUTH_REQUIRED');
 const tenant=context.tenants.find(item=>item.id===reference||item.slug===reference);
 if(!tenant||!context.allowedModules.includes('finance'))throw Error('FINANCE_READ_DENIED');
 return {organizationId:tenant.id};
}

/** Canonical READ and EXPORT are independent and are each intersected with the
 * effective application guard. This preserves explicit denies and role
 * simulation; no client-side RPC result can authorize an artifact alone. */
export async function financeArtifactAuthority(reference:string,scope:FinanceAuthorityScope,deps:{
 context:(reference:string)=>Promise<Context>;
 decide:(organizationId:string,permission:'READ'|'WRITE'|'EXPORT')=>Promise<Decision>;
 guard:(organizationId:string,submodule:string,action:'view'|'edit'|'export')=>Promise<Decision>;
},action?:FinanceAuthorityAction):Promise<FinanceArtifactAuthority>{
 const {organizationId}=await financeReadAuthority(reference,deps.context);
 const submodule=financeAuthoritySubmodules[scope];
 const [read,guardedRead]=await Promise.all([
  deps.decide(organizationId,'READ'),deps.guard(organizationId,submodule,'view'),
 ]);
 if(read.error||guardedRead.error)throw Error('FINANCE_AUTHORITY_UNAVAILABLE');
 const canRead=read.data===true&&guardedRead.data===true;
 if(action==='read'||!canRead)return {canRead,canWrite:false,canExport:false};
 if(action==='write'){
  const [writeDecision,guardedWrite]=await Promise.all([
   deps.decide(organizationId,'WRITE'),deps.guard(organizationId,submodule,'edit'),
  ]);
  if(writeDecision.error||guardedWrite.error)throw Error('FINANCE_AUTHORITY_UNAVAILABLE');
  return {canRead,canWrite:writeDecision.data===true&&guardedWrite.data===true,canExport:false};
 }
 const [exportDecision,guardedExport]=await Promise.all([
  deps.decide(organizationId,'EXPORT'),deps.guard(organizationId,submodule,'export'),
 ]);
 if(exportDecision.error||guardedExport.error){
  if(action==='export')throw Error('FINANCE_AUTHORITY_UNAVAILABLE');
  return {canRead,canWrite:false,canExport:false};
 }
 return {canRead,canWrite:false,canExport:exportDecision.data===true&&guardedExport.data===true};
}

export async function requestFinanceArtifactAuthority(reference:string,scope:FinanceAuthorityScope,action?:FinanceAuthorityAction,request:typeof fetch=fetch){
 const query=new URLSearchParams({scope});
 if(action)query.set('action',action);
 const response=await request(`/api/organizations/${encodeURIComponent(reference)}/finance/authority?${query.toString()}`,{
  cache:'no-store',credentials:'same-origin',
 });
 if(!response.ok)throw Error(response.status===401?'Connexion requise.':response.status===403?'Action Finance non autorisée dans ce périmètre.':'Vérification des droits Finance indisponible. Réessayez.');
 const value=await response.json() as Partial<FinanceArtifactAuthority>;
 if(typeof value.canRead!=='boolean'||typeof value.canWrite!=='boolean'||typeof value.canExport!=='boolean')throw Error('Vérification des droits Finance indisponible. Réessayez.');
 return value as FinanceArtifactAuthority;
}

/** A collection payment changes the cash measure and may close collections.
 * Both exact WRITE scopes are therefore mandatory, even for a partial payment. */
export async function requestFinanceCollectionPaymentAuthority(reference:string,request:typeof fetch=fetch){
 const [cash,collections]=await Promise.all([
  requestFinanceArtifactAuthority(reference,'cash','write',request),
  requestFinanceArtifactAuthority(reference,'collections','write',request),
 ]);
 return cash.canWrite&&collections.canWrite;
}
