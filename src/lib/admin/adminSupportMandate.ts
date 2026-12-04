export const supportMandateId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export type SupportParty="platform"|"owner";
export type SupportAction="request"|"withdraw"|"approve"|"decline"|"revoke";
export type SupportState="pending"|"approved"|"declined"|"withdrawn"|"revoked"|"expired";
export type SupportMandate={id:string;state:SupportState;requested_at:string;expires_at:string;reason:string;decision_reason:string|null};
export type SupportMandatePage={organization_id:string;party:SupportParty;mandate:SupportMandate|null};

const states=["pending","approved","declined","withdrawn","revoked","expired"] as const;
export const supportParty=(value:unknown):value is SupportParty=>value==="platform"||value==="owner";
const boundedReason=(value:unknown):value is string=>typeof value==="string"&&value.trim().length>=12&&value.length<=500;
const record=(row:unknown)=>row&&typeof row==="object"&&!Array.isArray(row)?row as Record<string,unknown>:null;

export function projectSupportMandate(raw:unknown,organization:string,party:SupportParty):SupportMandatePage|null{
 const row=record(raw);
 if(!row||row.organization_id!==organization||row.party!==party)return null;
 if(row.mandate===null)return {organization_id:organization,party,mandate:null};
 const data=record(row.mandate);
 if(!data)return null;
 const {id,requested_at,expires_at,reason,decision_reason}=data;
 const state=states.find(key=>key===data.state);
 if(typeof id!=="string"||!supportMandateId.test(id)||!state||typeof requested_at!=="string"||typeof expires_at!=="string"||
    Date.parse(expires_at)-Date.parse(requested_at)!==7200000||!boundedReason(reason)||
    (decision_reason!==null&&!boundedReason(decision_reason)))return null;
 return {organization_id:organization,party,mandate:{id,state,requested_at,expires_at,reason,decision_reason}};
}

export function supportMandateCommand(input:unknown){
 const row=record(input);
 if(!row)return null;
 const {organization,party,action,id}=row;
 const reason=typeof row.reason==="string"?row.reason.trim():"";
 if(typeof organization!=="string"||!supportMandateId.test(organization)||!supportParty(party)||typeof id!=="string"||
    !supportMandateId.test(id)||!boundedReason(reason))return null;
 if(party==="platform"?(action!=="request"&&action!=="withdraw"):(action!=="approve"&&action!=="decline"&&action!=="revoke"))return null;
 return {organization:organization.toLowerCase(),party,action,id:id.toLowerCase(),reason} as const;
}
