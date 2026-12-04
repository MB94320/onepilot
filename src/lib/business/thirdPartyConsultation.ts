import {commerceRecordId} from './commerceContinuity.ts';

export type ThirdPartyConsultationRole='client'|'supplier';
export type ThirdPartyConsultation={
 organizationId:string;
 id:string;
 role:ThirdPartyConsultationRole;
 legalName:string;
};

export function isThirdPartyConsultationRole(value:unknown):value is ThirdPartyConsultationRole{
 return value==='client'||value==='supplier';
}

export function readThirdPartyConsultation(
 value:unknown,organizationId:string,role:ThirdPartyConsultationRole,id:string,
):ThirdPartyConsultation|null{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==4)return null;
 const projection=value as Record<string,unknown>;
 if(projection.organizationId!==organizationId||projection.id!==id||projection.role!==role||
   typeof projection.legalName!=='string'||!projection.legalName.trim()||projection.legalName.length>500)return null;
 return {organizationId,id,role,legalName:projection.legalName};
}

type SummaryArguments={p_tenant:string;p_scope:ThirdPartyConsultationRole;p_object:string};

export async function fetchThirdPartyConsultation(
 rpc:(args:SummaryArguments)=>PromiseLike<{data:unknown;error:{code:string}|null}>,
 organizationId:string,scope:unknown,object:unknown,
){
 const id=commerceRecordId(object);
 if(!commerceRecordId(organizationId)||!id||!isThirdPartyConsultationRole(scope))return {status:400,data:null} as const;
 const reply=await Promise.resolve().then(()=>rpc({p_tenant:organizationId,p_scope:scope,p_object:id})).catch(()=>null);
 if(!reply)return {status:503,data:null} as const;
 if(reply.error)return {status:reply.error.code==='42501'?403:503,data:null} as const;
 const data=readThirdPartyConsultation(reply.data,organizationId,scope,id);
 return data?{status:200,data} as const:{status:503,data:null} as const;
}

export function thirdPartyConsultationHref(tenant:string,scope:unknown,object:unknown){
 const id=commerceRecordId(object);
 return isThirdPartyConsultationRole(scope)&&id
  ? `/${encodeURIComponent(tenant)}/tiers-consultation/${scope}/${id}`
  : null;
}

export function thirdPartyDelegationObject(input:string,tenant:string,scope:unknown){
 if(!isThirdPartyConsultationRole(scope))return null;
 const value=input.trim();
 const id=commerceRecordId(value);
 if(id)return id;
 try {
  const url=new URL(value,'https://p6one.invalid');
  if(!['https:','http:'].includes(url.protocol))return null;
  const segments=url.pathname.split('/').slice(1).map(decodeURIComponent);
  if(segments[0]!==tenant)return null;
  if(segments.length===4&&segments[1]==='tiers-consultation'&&segments[2]===scope)return commerceRecordId(segments[3]);
  const parties=url.searchParams.getAll('partyId');
  return segments.length===3&&segments[1]==='commerce'&&segments[2]==='tiers'&&parties.length===1?commerceRecordId(parties[0]):null;
 } catch {
  return null;
 }
}
