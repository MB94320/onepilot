import {commerceRecordId} from './commerceContinuity.ts';

type Contact={id:string;externalOrganizationId?:string};
type Party={id:string};

function exactId<T extends {id:string}>(value:unknown,rows:readonly T[]){
 const id=commerceRecordId(value);
 if(!id)return null;
 const matches=rows.filter(row=>commerceRecordId(row.id)===id);
 return matches.length===1?matches[0]:null;
}

export function commerceContactSelection<T extends Contact>(search:Pick<URLSearchParams,'getAll'>,contacts:readonly T[]){
 const values=search.getAll('contactId');
 return {requested:values.length>0,contact:values.length===1?exactId(values[0],contacts):null};
}

export function commerceContactParty<T extends Party>(contact:Contact,parties:readonly T[]){
 return exactId(contact.externalOrganizationId,parties);
}

export function commercePartyOriginContact<T extends Contact>(search:Pick<URLSearchParams,'getAll'>,party:Party,contacts:readonly T[]){
 const values=search.getAll('contactOrigin');
 const contact=values.length===1?exactId(values[0],contacts):null;
 return contact&&commerceContactParty(contact,[party])?contact:null;
}
