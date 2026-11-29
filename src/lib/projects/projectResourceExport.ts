import {exportDeniedMessage} from '../p6-ui/exportAuthorization.ts';

/** Exporting a joined projection requires both existing effective decisions.
 * Neither READ nor a rejected/unavailable authority can imply extraction. */
export async function projectResourceExportAllowed(project:()=>Promise<boolean>,resources:()=>Promise<boolean>){
 const decisions=await Promise.allSettled([Promise.resolve().then(project),Promise.resolve().then(resources)]);
 return decisions.every(result=>result.status==='fulfilled'&&result.value===true);
}

/** The initially rendered capability is for presentation. Each extraction reads
 * the two effective authorities again on the same guarded project route. */
export async function requestProjectResourceExportAuthority(orgId:string,projectId:string|undefined|null,request:typeof fetch=fetch){
 if(!orgId||!projectId)throw Error(exportDeniedMessage);
 const path=`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/staffing?view=workload-export-authority`;
 const response=await request(path,{cache:'no-store',credentials:'same-origin'});
 if(response.status===401||response.status===403||response.status===404)throw Error(exportDeniedMessage);
 if(!response.ok)throw Error('PROJECT_RESOURCE_EXPORT_AUTHORITY_UNAVAILABLE');
 const authority=await response.json() as {authorized?:unknown};
 if(authority?.authorized!==true)throw Error('PROJECT_RESOURCE_EXPORT_AUTHORITY_UNAVAILABLE');
}
