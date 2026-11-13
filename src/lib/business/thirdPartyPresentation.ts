import {semanticEntry} from './taxonomies.ts';
export function contactStatus(contact:{status?:string|null}){
 return semanticEntry(contact.status??'')??{label:'Non renseigné',tone:'neutral' as const};
}
export function thirdPartyStatus(party:{status:string;reviewRequired:boolean}){
 if(party.reviewRequired)return {label:'À vérifier',tone:'warning' as const};
 return semanticEntry(party.status)??{label:'À qualifier',tone:'neutral' as const};
}
export function thirdPartyIsActive(party:{status:string;reviewRequired:boolean}){
 return !party.reviewRequired&&party.status.toLowerCase()==='active';
}
