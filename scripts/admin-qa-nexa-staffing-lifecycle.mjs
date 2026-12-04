const scopedKeys=["assignedHours","periodEnd","periodStart","scope","status","undercoverageHours"];

export function nexaStaffingReadDecision(receipt){
 const {status,cache,keys,error,scope}=receipt;
 if(!/private.*no-store/.test(cache??""))throw Error("Staffing response is not a private fresh read.");
 if(status===403&&error==="RESOURCE_READ_DENIED"&&keys.length===1&&keys[0]==="error")return "denied";
 if(status===200&&scope==="project_staffing"&&keys.length===scopedKeys.length&&keys.every((key,index)=>key===scopedKeys[index]))return "allowed";
 throw Error(`Unexpected scoped Staffing response (HTTP ${status}).`);
}

export async function awaitNexaStaffingTransition(read,expected,{
 timeout=480000,interval=5000,now=()=>performance.now(),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
}={}){
 const end=now()+timeout;
 while(now()<end){
  const decision=nexaStaffingReadDecision(await read());
  if(now()>=end)break;
  if(decision===expected)return;
  await pause(Math.min(interval,end-now()));
 }
 throw Error(`Timed out while waiting for the canonical Staffing decision: ${expected}.`);
}
