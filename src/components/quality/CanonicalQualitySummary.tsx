'use client';
import {P6KpiCard,P6KpiGrid,P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {qualityPlanKpis} from '@/lib/business/qualityRecords';
import {qualityReferenceLabel} from '@/lib/business/taxonomies';

/** Project / Quality share scoped canonical rows, with no parallel dashboard master. */
export function CanonicalQualitySummary({risks,actions,nonconformities}:{risks:Record<string,unknown>[];actions:Record<string,unknown>[];nonconformities:Record<string,unknown>[]}){
 const kpi=qualityPlanKpis(risks,actions,nonconformities,new Date().toISOString().slice(0,10));
 return <P6SectionCard title="Qualité — risques et plan d’actions" description="Indicateurs des mêmes objets canoniques. Une action terminée n’est pas une efficacité validée ; un résiduel absent reste non évalué.">
  <P6KpiGrid><P6KpiCard meaning="in_progress" label="Risques ouverts" value={kpi.risks.open} tone={kpi.risks.open?'warning':'neutral'}/><P6KpiCard meaning="critical" label="Risques critiques" value={kpi.risks.critical} tone={kpi.risks.critical?'danger':'neutral'}/><P6KpiCard meaning="open_actions" label="Actions ouvertes" value={kpi.actions.open}/><P6KpiCard meaning="overdue" label="Actions en retard" value={kpi.actions.late} tone={kpi.actions.late?'danger':'neutral'}/></P6KpiGrid>
  <P6PropertyGrid items={[{label:'Risques — total',value:kpi.risks.total},{label:'En analyse / traitement',value:kpi.risks.treating},{label:'Acceptés',value:kpi.risks.accepted},{label:'Clos',value:kpi.risks.closed},{label:'Sans action',value:kpi.risks.withoutActions},{label:'Résiduels non évalués',value:kpi.risks.residualUnknown},{label:'Actions critiques ouvertes',value:kpi.actions.critical},{label:'À échéance sous 7 jours',value:kpi.actions.dueSoon},{label:'Actions clôturées',value:kpi.actions.closed},{label:'Actions inefficaces',value:kpi.actions.ineffective},{label:'NC ouvertes',value:kpi.nc.open},{label:'8D clôturés',value:kpi.nc.closedEightD},...Object.entries(kpi.actions.byOrigin).map(([origin,count])=>({label:`Actions — ${qualityReferenceLabel('action_origin',origin)}`,value:count}))]}/>
 </P6SectionCard>;
}
