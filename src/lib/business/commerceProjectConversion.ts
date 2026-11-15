import {commerceRecordId} from './commerceContinuity.ts';

export type CommerceProjectConversionReceipt={id:string;number:string;alreadyCreated:boolean};

export function commerceProjectConversionReceipt(value:unknown,opportunityId:string):CommerceProjectConversionReceipt|null {
 if(!value||typeof value!=='object'||!('id' in value)||!('number' in value))return null;
 if('alreadyCreated' in value&&typeof value.alreadyCreated!=='boolean')return null;
 const id=commerceRecordId(value.id);
 const number=typeof value.number==='string'?value.number.trim():'';
 const alreadyCreated='alreadyCreated' in value&&value.alreadyCreated===true;
 const expected=commerceRecordId(opportunityId);
 const source='sourceOpportunityId' in value?commerceRecordId(value.sourceOpportunityId):null;
 if(!id||!number||!expected||('sourceOpportunityId' in value&&source!==expected)||(!alreadyCreated&&source!==expected))return null;
 return {id,number,alreadyCreated};
}

export async function readCommerceConversionProject(orgId:string,opportunityId:string,receipt:CommerceProjectConversionReceipt|null,signal:AbortSignal,request:typeof fetch=fetch){
 const expected=commerceRecordId(opportunityId);
 if(!orgId||!expected)return null;
 signal.throwIfAborted();
 const query=new URLSearchParams({module:'commerce',opportunityDetail:expected});
 const response=await request(`/api/organizations/${encodeURIComponent(orgId)}/business?${query}`,{cache:'no-store',credentials:'same-origin',signal});
 if(!response.ok)return null;
 const detail=await response.json();
 signal.throwIfAborted();
 const projectId=commerceRecordId(detail?.linkedProjectId);
 return detail?.id===expected&&projectId&&(!receipt||receipt.id===projectId)?projectId:null;
}

export function commerceConversionRefusal(error:unknown){
 const code=error instanceof Error&&'code' in error?error.code:null;
 switch(code){
  case 'AVV_NOT_READY': return 'presales';
  case 'HANDOVER_NOT_READY': return 'handover';
  case 'IDEMPOTENCY_CONFLICT': return 'conflict';
  case 'AUTH_REQUIRED':case 'FORBIDDEN':case 'TENANT_DENIED':case 'ROLE_DENIED':case 'GRANT_DENIED':case 'ENTITLEMENT_DENIED': return 'denied';
  case 'REASON_REQUIRED':case 'VALIDATION_ERROR':return 'invalid';
  default:return null;
 }
}
