import { featureCell, type CommercialFeature } from './commercial.ts';

/** Public commercial metadata, never an effective user permission or an IAM source. */
export type PublicCapability = CommercialFeature & {
  allocation_recorded: boolean;
  enabled: boolean;
  commercial_included: boolean;
  allocation_availability: string | null;
  execution_enabled: boolean | null;
};
export type CapabilityOffer = { plan_id: string; plan_version_id: string; code: string; name: string; capabilities?: PublicCapability[] };
export type CapabilityCell = { label: string; state: 'included' | 'excluded' | 'planned' | 'contract' | 'unknown'; executable: boolean };
export type CapabilityRow = { id: string; category: string; label: string; description: string; cells: Record<string, CapabilityCell> };

export function publicCapabilityCell(capability: PublicCapability): CapabilityCell {
  if (!capability.allocation_recorded) return {label:'Non inclus',state:'excluded',executable:false};
  const entitlement = {key:capability.entitlement_key,enabled:capability.enabled,quota:{commercial_included:capability.commercial_included,availability:capability.allocation_availability ?? undefined,execution_enabled:capability.execution_enabled ?? undefined}};
  const cell = featureCell({entitlements:[entitlement]},capability);
  if (!cell.allocated) return {label:'Non inclus',state:'excluded',executable:false};
  if (capability.availability === 'PLANNED' || capability.allocation_availability === 'PLANNED') return {label:'Prévu · non disponible',state:'planned',executable:false};
  if (capability.availability === 'CONTRACT' || capability.allocation_availability === 'CONTRACT') return {label:'Sur devis · contrat requis',state:'contract',executable:false};
  if (!cell.executable || capability.execution_enabled === false) return {label:'Inclus · activation à confirmer',state:'unknown',executable:false};
  return {label:'Inclus',state:'included',executable:true};
}

export function comparePublicCapabilities(offers: readonly CapabilityOffer[]) {
  if (!offers.length || offers.some(offer=>!offer.capabilities?.length)) return {rows:[] as CapabilityRow[],issues:['CAPABILITY_SOURCE_UNAVAILABLE']};
  const definitions = new Map<string, PublicCapability>();
  const issues:string[]=[];
  for (const offer of offers) {
    const seen=new Set<string>();
    for (const feature of offer.capabilities!) {
      if (seen.has(feature.feature_key)) {issues.push('DUPLICATE_CAPABILITY');continue;}
      seen.add(feature.feature_key);
      if (!['AVAILABLE','PLANNED','CONTRACT'].includes(feature.availability)) {issues.push('INVALID_AVAILABILITY');continue;}
      const previous=definitions.get(feature.feature_key);
      if (previous && [previous.fr_label!==feature.fr_label,previous.entitlement_key!==feature.entitlement_key,previous.availability!==feature.availability,previous.category!==feature.category].some(Boolean)) issues.push('CAPABILITY_DEFINITION_MISMATCH');
      definitions.set(feature.feature_key,feature);
    }
  }
  if (issues.length) return {rows:[] as CapabilityRow[],issues:[...new Set(issues)]};
  const rows=[...definitions.values()].sort((a,b)=>a.display_order-b.display_order||a.feature_key.localeCompare(b.feature_key)).map(feature=>({
    id:feature.feature_key,category:feature.category,label:feature.fr_label,description:feature.description,
    cells:Object.fromEntries(offers.map(offer=>{
      const allocation=offer.capabilities!.find(item=>item.feature_key===feature.feature_key);
      return [offer.plan_id,allocation?publicCapabilityCell(allocation):{label:'Attribution non documentée',state:'unknown',executable:false} as CapabilityCell];
    })),
  }));
  // Report hierarchy anomalies; never grant or invent an inherited allocation.
  const enterprise=offers.find(offer=>offer.code==='enterprise');
  if (enterprise) for (const row of rows) {
    const expected=offers.some(offer=>offer.code!=='enterprise'&&['included','planned'].includes(row.cells[offer.plan_id].state));
    if (expected&&!['included','planned'].includes(row.cells[enterprise.plan_id].state)) issues.push('ENTERPRISE_CAPABILITY_GAP');
  }
  return {rows,issues:[...new Set(issues)]};
}
