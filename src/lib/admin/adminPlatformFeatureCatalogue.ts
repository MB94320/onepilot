import type {CommercialFeature} from "../subscription/commercial.ts";

export type AdminPlatformFeature=CommercialFeature & {
 id:string;
 module_key:string|null;
 module_label:string|null;
 module_active:boolean|null;
};

export const adminFeatureCatalogueWorkspaceDefaults={admin_feature:""};

export function adminPlatformFeatureSelection(features:readonly AdminPlatformFeature[],references:readonly string[]){
 return references.length===1&&references[0]?features.find(feature=>feature.feature_key===references[0])??null:null;
}

const availability=["AVAILABLE","PLANNED","CONTRACT"] as const;
const isRecord=(value:unknown):value is Record<string,unknown>=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const nonempty=(value:unknown):value is string=>typeof value==="string"&&value.trim()!=="";

export function parseAdminPlatformFeatureCatalogue(value:unknown):AdminPlatformFeature[]|null {
 if(!isRecord(value)||value.scope!=="platform"||!Array.isArray(value.rows)||value.rows.length>500)return null;
 const rows:AdminPlatformFeature[]=[];
 const seen=new Set<string>();
 for(const feature of value.rows){
  if(!isRecord(feature)||!nonempty(feature.feature_key)||seen.has(feature.feature_key)||
    !nonempty(feature.category)||!nonempty(feature.fr_label)||typeof feature.description!=="string"||
    !nonempty(feature.entitlement_key)||!availability.includes(feature.availability as CommercialFeature["availability"])||
    typeof feature.display_order!=="number"||!Number.isSafeInteger(feature.display_order)||typeof feature.scope_note!=="string")return null;
  const {module_key,module_label,module_active}=feature;
  if(module_key===null?(module_label!==null||module_active!==null)
    :(!nonempty(module_key)||!nonempty(module_label)||typeof module_active!=="boolean"))return null;
  seen.add(feature.feature_key);
  rows.push({
   id:feature.feature_key,feature_key:feature.feature_key,category:feature.category,fr_label:feature.fr_label,
   description:feature.description,entitlement_key:feature.entitlement_key,availability:feature.availability as CommercialFeature["availability"],
   display_order:feature.display_order,scope_note:feature.scope_note,
   module_key:module_key as string|null,module_label:module_label as string|null,module_active:module_active as boolean|null,
  });
 }
 return rows.sort((a,b)=>a.display_order-b.display_order||a.feature_key.localeCompare(b.feature_key));
}
