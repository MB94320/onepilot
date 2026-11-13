import {assertResourceCollectionComplete} from './resourceCollection.ts';
import {resourceSourceUnavailable} from './resourceSourceAvailability.ts';

/** A missing contextual source can narrow the workflow without hiding the canonical time register. */
export function optionalTimeRows<T>(name:string,result:{data:T[]|null;error:unknown}) {
 const unavailable=resourceSourceUnavailable([{source:name,error:result.error}]);
 if(unavailable)return {available:false,rows:[] as T[],notice:unavailable.message};
 try{
  assertResourceCollectionComplete(result.data);
  return {available:true,rows:result.data??[],notice:null};
 }catch{
  return {available:false,rows:[] as T[],notice:name+' : lecture incomplète. Les mesures et actions qui en dépendent sont indisponibles.'};
 }
}
