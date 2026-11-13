import type {HTMLAttributes} from 'react';
import {ColorRegistry,BadgeStateColors,BadgeCategoryColors,badgeCategory,categoryBadgeColor,type BusinessTone,type BadgeStateColor} from '@/lib/business/semantics';
import {semanticEntry} from '@/lib/business/taxonomies';
/** A category code selects a nominal color; lifecycle/severity keeps its governed semantic tone. */
export function P6SemanticBadge({label,tone,detail,category,categoryValue,semanticValue,badgeColor,...attributes}:Omit<HTMLAttributes<HTMLSpanElement>,'children'|'className'>&{label:string;tone?:BusinessTone;detail?:string;category?:string;categoryValue?:string;semanticValue?:string;badgeColor?:BadgeStateColor}){
 const canonical=semanticEntry(semanticValue??label),resolved=tone??canonical?.tone??'neutral';
 const stateColor=category?undefined:badgeColor??(resolved===canonical?.tone?canonical?.badgeColor:undefined);
 const color=category?categoryBadgeColor(categoryValue??label,label,category):!canonical&&semanticValue===undefined?badgeCategory(label):null;
 return <span {...attributes} data-p6-badge-tone={resolved} data-p6-badge-value={semanticValue} data-p6-badge-state={stateColor} data-p6-badge-category={color??undefined} data-p6-badge-reference={category} title={detail??attributes.title} className={`inline-flex shrink-0 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-4 ${color?BadgeCategoryColors[color]:stateColor?BadgeStateColors[stateColor]:ColorRegistry[resolved]}`}>{category||semanticValue!==undefined?label:canonical?.label??label}</span>;
}
