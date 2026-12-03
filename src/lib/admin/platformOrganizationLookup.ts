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
