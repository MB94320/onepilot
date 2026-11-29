import { BadgeConceptRegistry,ColorRegistry,type BusinessTone } from '@/lib/business/semantics';
import { semanticEntry,qualityReferenceEntry,qualityReferenceLabel,qualityReferenceIsCategory,type QualityReference } from '@/lib/business/taxonomies';
import { projectStatusSemantic } from '@/lib/projects/projectSemantics';
import { commercialStageKey, commercialStageLabel } from '@/lib/business/commerceMetrics';
import { P6SemanticBadge as CanonicalBadge } from './P6SemanticBadge';

export function P6BusinessBadge({concept,value,label,missingLabel='Non renseigné'}:{concept:keyof typeof BadgeConceptRegistry;value?:string|number|null;label?:string;missingLabel?:string}){
 const entry=BadgeConceptRegistry[concept];const unknown=value===null;const caption=label??entry.label;
 return <span data-p6-business-badge={concept} className={`inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-4 ${ColorRegistry[unknown?'neutral':entry.tone]}`} title={unknown?missingLabel:caption}>{caption}{value!==undefined&&<> : {unknown?missingLabel:value}</>}</span>;
}
// Compatibility path: preserve the complete canonical badge contract, including categories.
export {P6SemanticBadge} from './P6SemanticBadge';
export function P6GovernedBadge({reference,value,displayLabel}:{reference:QualityReference;value:unknown;displayLabel?:string}){const entry=qualityReferenceEntry(reference,value);return <CanonicalBadge label={displayLabel??qualityReferenceLabel(reference,value)} semanticValue={displayLabel===undefined?undefined:String(value??"")} tone={entry?.tone??'neutral'} category={entry&&qualityReferenceIsCategory(reference)?reference:undefined} categoryValue={entry?String(value):undefined}/>;}
export function P6RecordStatusBadge({status,label}: {status?: string | null; label?: string}) {
 const canonical=semanticEntry(status??''), project=projectStatusSemantic(status);
 const tone:BusinessTone=canonical?.tone??({sky:'info',emerald:'success',amber:'warning',rose:'danger',slate:'neutral'} as const)[project.tone];
 const cellTone=({info:'sky',success:'emerald',warning:'amber',danger:'rose',neutral:'slate'} as const)[tone];
 return <CanonicalBadge label={label??canonical?.label??project.label} tone={tone} data-golden-semantic-cell data-tone={cellTone}/>;
}

/** Canonical opportunity-stage presentation shared by tables, cards and detail views. */
export function P6OpportunityStageBadge({stage,label}:{stage?:string|null;label?:string}){
 const key=commercialStageKey(stage??'');
 const tone:BusinessTone=key==='won'?'success':key==='lost'?'danger':key==='negotiation'?'warning':key==='proposal'?'info':'neutral';
 return <CanonicalBadge label={label??commercialStageLabel(key)} tone={tone} category={['discovery','qualification','proposal','negotiation','won','lost'].includes(key)?'opportunity_stage':undefined} categoryValue={key}/>;
}
