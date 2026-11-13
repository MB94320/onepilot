/** Exporting a joined projection requires both existing effective decisions.
 * Neither READ nor a rejected/unavailable authority can imply extraction. */
export async function projectResourceExportAllowed(project:()=>Promise<boolean>,resources:()=>Promise<boolean>){
 const decisions=await Promise.allSettled([Promise.resolve().then(project),Promise.resolve().then(resources)]);
 return decisions.every(result=>result.status==='fulfilled'&&result.value===true);
}
