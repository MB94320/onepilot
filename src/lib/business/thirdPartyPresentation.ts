import {semanticEntry} from './taxonomies.ts';
const statusLabelsEn:Readonly<Record<string,string>>={
 active:'Active',inactive:'Inactive',suspended:'Suspended',archived:'Archived',
 pending:'Pending',review:'In review',in_review:'In review',revoked:'Revoked',
 blocked:'Blocked',draft:'Draft',expired:'Expired',cancelled:'Cancelled',
};
export function thirdPartyStatusKey(value:unknown){
 return typeof value==='string'&&semanticEntry(value)?value.trim().toLowerCase():'unknown';
}
function statusLabel(value:string,english:boolean){
 const entry=semanticEntry(value);
 if(!entry)return null;
 const key=thirdPartyStatusKey(value);
 return english?{...entry,label:Object.hasOwn(statusLabelsEn,key)?statusLabelsEn[key]:value}:entry;
}
export function contactStatus(contact:{status?:string|null},english=false){
 return statusLabel(contact.status??'',english)??{label:english?'Not provided':'Non renseigné',tone:'neutral' as const};
}
export function thirdPartyStatus(party:{status:string;reviewRequired:boolean},english=false){
 if(party.reviewRequired)return {label:english?'Review required':'À vérifier',tone:'warning' as const};
 return statusLabel(party.status,english)??{label:english?'To qualify':'À qualifier',tone:'neutral' as const};
}
export function thirdPartyIsActive(party:{status:string;reviewRequired:boolean}){
 return !party.reviewRequired&&party.status.toLowerCase()==='active';
}
