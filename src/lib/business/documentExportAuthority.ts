type Context={tenants:readonly {id:string;slug:string|null}[];allowedModules:readonly string[]}|null;
export async function documentReadAuthority(reference:string,readContext:(reference:string)=>Promise<Context>,required:'documents'|'quality'|readonly ('documents'|'quality')[]='documents'){
 const context=await readContext(reference).catch(error=>{
  if(error instanceof Error&&error.message==="TENANT_DENIED")throw Error("DOCUMENT_READ_DENIED");
  throw error;
 });
 if(!context)throw Error('AUTH_REQUIRED');
 const tenant=context.tenants.find(item=>item.id===reference||item.slug===reference);
 const modules=typeof required==="string"?[required]:required;
 if(!tenant||!modules.every(module=>context.allowedModules.includes(module)))throw Error('DOCUMENT_READ_DENIED');
 return {canRead:true as const,organizationId:tenant.id};
}
export async function documentExportAuthority(reference:string,deps:{context:(reference:string)=>Promise<Context>;decide:(organizationId:string)=>Promise<{data:unknown;error:unknown}>}){
 const {organizationId}=await documentReadAuthority(reference,deps.context);
 const decision=await deps.decide(organizationId);
 if(decision.error)throw Error('DOCUMENT_AUTHORITY_UNAVAILABLE');
 return {canRead:true,canExport:decision.data===true};
}
