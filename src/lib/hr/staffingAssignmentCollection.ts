import {resourcePagedCollection,type ResourcePage} from './resourcePagedCollection.ts';
import {missingResourceColumn} from './resourceSourceCompatibility.ts';

/** Read one schema consistently across all pages. An older database may omit
 * its optional Need relation; its assignments still contribute to capacity. */
export async function staffingAssignmentCollection<T extends {id:string}>(read:(from:number,to:number,withNeed:boolean)=>PromiseLike<ResourcePage<T>>){
 const collect=(withNeed:boolean)=>resourcePagedCollection((from,to)=>read(from,to,withNeed),row=>row.id,500,100000);
 try{
  return await collect(true);
 }catch(error){
  if(!missingResourceColumn(error,'staffing_need_id'))throw error;
  return collect(false);
 }
}
