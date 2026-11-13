type ScopeArguments={p_tenant:string;p_project:string};
type ScopeResult={data:unknown;error:{code?:string;message:string}|null};
/** Only absence of this precise capability may use the existing guarded read
 * contract. A denial, timeout or missing internal dependency never falls back. */
export async function readProjectResourceScope(rpc:(name:string,args:ScopeArguments)=>PromiseLike<ScopeResult>,tenantId:string,projectId:string){
 const args={p_tenant:tenantId,p_project:projectId},result=await rpc('p6_project_resource_scope',args);
 if(result.error?.code==='PGRST202'&&/function\s+(?:public\.)?p6_project_resource_scope\s*\(/i.test(result.error.message))return rpc('p6_project_record_detail',args);
 return result;
}
