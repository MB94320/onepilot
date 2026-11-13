import type {ColumnFilterValue} from "./columnFilters";
type Search={get:(key:string)=>string|null;toString:()=>string};
/** URL display filters only: own declared columns, never authority or drafts. */
export function readWorkspaceSelections(value:string,keys:readonly string[]):Record<string,string[]> {
 try {
  const parsed:unknown=JSON.parse(value);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return {};
  return Object.fromEntries(keys.flatMap(key=>{
   if(!Object.hasOwn(parsed,key))return [];
   const selected=(parsed as Record<string,unknown>)[key];
   return Array.isArray(selected)&&selected.every(item=>typeof item==='string')?[[key,selected]]:[];
  }));
 } catch {return {};}
}
export function readWorkspaceColumnFilters(value:string,keys:readonly string[]):Record<string,ColumnFilterValue> {
 try {
  const parsed:unknown=JSON.parse(value);
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return {};
  return Object.fromEntries(keys.flatMap(key=>{
   const selected=Object.hasOwn(parsed,key)?(parsed as Record<string,unknown>)[key]:null;
   if(!selected||typeof selected!=='object'||Array.isArray(selected))return [];
   const fields=Object.fromEntries(['text','min','max'].flatMap(field=>{
    const item=Object.hasOwn(selected,field)?(selected as Record<string,unknown>)[field]:null;
    return typeof item==='string'?[[field,item]]:[];
   }));
   const values=Object.hasOwn(selected,"values")?(selected as Record<string,unknown>).values:null;
   const multi=Array.isArray(values)&&values.every(item=>typeof item==='string')?{values:[...new Set(values)]}:{};
   const result={...fields,...multi};
   return Object.keys(result).length?[[key,result]]:[];
  }));
 }catch{return {};}
}
export type WorkspaceFields<T>={[K in keyof T]:string};
export type WorkspaceAliases<T>=Partial<Record<keyof T,string>>;
export function readWorkspaceQuery<T extends Record<string,string>>(search:Search,defaults:T,aliases:WorkspaceAliases<T>={}):WorkspaceFields<T>{
 return Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,search.get(aliases[key]??key)??value])) as WorkspaceFields<T>;
}
/** Opt-in controls only. Preserve object links and unrelated query parameters. */
export function mergeWorkspaceQuery<T extends Record<string,string>>(search:Search,defaults:T,updates:Partial<WorkspaceFields<T>>,aliases:WorkspaceAliases<T>={}){
 const next=new URLSearchParams(search.toString());
 for(const key of Object.keys(defaults)){if(!(key in updates))continue;const value=updates[key];if(value)next.set(aliases[key]??key,value);else next.delete(aliases[key]??key);}
 return next.toString();
}
