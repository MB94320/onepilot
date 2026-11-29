import {exportDeniedMessage} from '../p6-ui/exportAuthorization.ts';

export const auditAuthorityProjectBatch = 32;
export const auditAuthorityProjectId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function requestAuditRegistryAuthority(
 orgId:string,
 action:'read'|'export',
 projectIds:readonly string[],
 request:typeof fetch=fetch,
){
 const unavailable='AUDIT_AUTHORITY_UNAVAILABLE';
 const denied=action==='export'?exportDeniedMessage:'Lecture des audits non autorisée dans ce périmètre.';
 const projects=[...new Set(projectIds.map(id=>id.toLowerCase()))];
 if(!orgId||!projects.length||projects.some(id=>!auditAuthorityProjectId.test(id)))throw Error(denied);
 const path='/api/organizations/'+encodeURIComponent(orgId)+'/quality/audits';
 for(let start=0;start<projects.length;start+=auditAuthorityProjectBatch){
  const search=new URLSearchParams({view:action+'-authority'});
  for(const id of projects.slice(start,start+auditAuthorityProjectBatch))search.append('projectId',id);
  const response=await request(path+'?'+search,{cache:'no-store',credentials:'same-origin'}).catch(()=>{throw Error(unavailable);});
  if(response.status===401||response.status===403||response.status===404)throw Error(denied);
  if(!response.ok)throw Error(unavailable);
  const result=await response.json().catch(()=>null);
  if(result?.authorized!==true)throw Error(unavailable);
 }
}
