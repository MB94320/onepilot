import { organizationContractId } from "./adminOrganizationContract.ts";

export const platformOrganizationLookupFields=["name","slug","reference"] as const;
export type PlatformOrganizationLookupField=(typeof platformOrganizationLookupFields)[number];
export type PlatformOrganizationLookup=
 | {state:"none"}
 | {state:"invalid"}
 | {state:"search";field:PlatformOrganizationLookupField;value:string};

export function parsePlatformOrganizationLookup(raw:unknown,rawField:unknown):PlatformOrganizationLookup{
 if(raw===undefined)return {state:"none"};
 const field=platformOrganizationLookupFields.find(option=>option===rawField);
 if(typeof raw!=="string"||!field||raw.length>120||[...raw].some(character=>{
  const code=character.charCodeAt(0);
  return code<32||code===127;
 }))return {state:"invalid"};
 const value=raw.trim();
 if(!value)return {state:"none"};
 if(field==="reference"&&!organizationContractId.test(value))return {state:"invalid"};
 return {state:"search",field,value:field==="reference"?value.toLowerCase():value};
}

/** Escapes PostgreSQL regular expression operators before an imatch filter. */
export function literalOrganizationSearchPattern(value:string){
 return value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
}

export function parsePlatformOrganizationRegistryPage(value: unknown,offset: number,lookup: PlatformOrganizationLookup) {
 if(!value||typeof value!=="object")return null;
 const data=value as Record<string,unknown>;
 const total=data.total;
 if(data.scope!=="platform"||data.offset!==offset||data.limit!==50||
   typeof total!=="number"||!Number.isSafeInteger(total)||total<0||!Array.isArray(data.rows)||
   data.rows.length!==Math.min(50,Math.max(0,total-offset)))return null;
 const exact=lookup.state==="search"&&lookup.field==="reference"?lookup.value:null;
 if(exact&&total>1)return null;
 const ids=new Set<string>();
 const rows=[];
 for(const raw of data.rows){
  if(!raw||typeof raw!=="object")return null;
  const {id,name,slug,type,created_at}=raw as Record<string,unknown>;
  if(typeof id!=="string"||!organizationContractId.test(id)||ids.has(id)||(exact&&id!==exact)||
    typeof name!=="string"||!name.trim()||(slug!==null&&typeof slug!=="string")||
    typeof type!=="string"||typeof created_at!=="string"||!Number.isFinite(Date.parse(created_at)))return null;
  ids.add(id);
  rows.push({id,name,slug,type,created_at,organization:name});
 }
 return {rows,total};
}
