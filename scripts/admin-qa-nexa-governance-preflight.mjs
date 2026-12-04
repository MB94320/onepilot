export const nexaGovernanceTarget={
 organization:"d3600000-0000-4000-8002-000000000000",
 project:"0678dde3-ffd2-4134-b06c-e4d64391151d",
 retex:"6565f74f-a527-481c-9e73-2b28a68f72cb",
};

export function nexaGovernancePreflightObserved(result,actor){
 return result.status===200&&result.projectVerified||
  actor==="approver"&&result.status===403&&result.error==="GRANT_DENIED";
}

// Executed inside the authenticated page. Record capabilities and identifiers only.
export async function collectNexaGovernancePreflight({organization,project,retex},request=fetch){
 const path=`/api/organizations/${organization}/projects/${project}/governance`;
 const response=await request(path,{method:"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)});
 const empty={status:response.status,projectVerified:false,canWrite:null,canApprove:null,retexPresent:null};
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result)return {...empty,error:typeof result?.error==="string"&&/^[A-Z_]{1,60}$/.test(result.error)?result.error:null};
 if(!/private.*no-store/.test(response.headers.get("cache-control")??"")||result.projectRecordsV1!==true||
    result.currentSnapshot?.project?.id!==project||typeof result.canWrite!=="boolean"||typeof result.canApprove!=="boolean"||
    !Array.isArray(result.versions)||result.versions.some(version=>version?.project_id!==project||version.organization_id!==organization)){
  return {...empty,error:"UNVERIFIED_PROJECT_PROJECTION"};
 }
 const versions=result.versions.filter(version=>version.id===retex);
 if(versions.length>1||versions.some(version=>version.kind!=="RETEX"))return {...empty,error:"UNVERIFIED_RETEX_PROJECTION"};
 return {status:response.status,projectVerified:true,canWrite:result.canWrite,canApprove:result.canApprove,retexPresent:versions.length===1,error:null};
}
