import {commerceRecordId} from './commerceContinuity.ts';

export function commercialDocumentSelection<T extends {id:string}>(
 search:Pick<URLSearchParams,'getAll'>,rows:readonly T[],ready:boolean,routeId?:string,
){
 const incoming=search.getAll('documentId'),selected=search.getAll('documentDetailId');
 const values=[...incoming,...selected];
 const close=search.getAll('documentDetailClosed');
 const implicit=values.length===0&&close.length===0?routeId:undefined;
 const requested=values.length>0||Boolean(implicit);
 const id=values.length===1?commerceRecordId(values[0]):values.length===0?commerceRecordId(implicit):null;
 const matches=ready&&id?rows.filter(row=>commerceRecordId(row.id)===id):[];
 return {requested,valid:id!==null,row:matches.length===1?matches[0]:null};
}
