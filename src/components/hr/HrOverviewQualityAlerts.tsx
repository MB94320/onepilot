'use client';
import Link from 'next/link';
import {AlertTriangle,BellRing,Lightbulb} from 'lucide-react';
import {GoldenAlertsShell} from '@/components/golden/GoldenAlertsShell';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6EmptyState} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {formatP6Number} from '@/lib/p6-ui/formatters';
import {hrOverviewAlertKinds,hrOverviewAlertResourceHref,type hrOverviewAlertFindings} from '@/lib/hr/hrOverviewAlerts';
import {ResourceDataTable} from './ResourceDataTable';

const alertCopy={
 fr:{
  summary:'Synthèse des alertes',alerts:'Constats par catégorie',recommendations:'Actions recommandées',
  people:'Fiches analysées',findings:'Informations à compléter',completion:'Complétude',
  attachment:'Rattachement',contract:'Type de contrat',manager:'Manager',contact:'Coordonnées professionnelles',
  'work-schedule':'Rythme de travail',cost:'Coût à vérifier',person:'Ressource',
  table:'Fiches à compléter',open:'Ouvrir la fiche',empty:'Aucun constat à traiter sur les fiches visibles.',
  reviewCosts:'Contrôler les sources de coût avant leur utilisation en valorisation.',
  updateRecord:'Ouvrir la fiche concernée pour vérifier et renseigner les champs signalés.',
 },
 en:{
  summary:'Alerts summary',alerts:'Findings by category',recommendations:'Recommended actions',
  people:'Records reviewed',findings:'Missing information',completion:'Record completeness',
  attachment:'Organization assignment',contract:'Contract type',manager:'Manager',contact:'Professional contacts',
  'work-schedule':'Working schedule',cost:'Cost to review',person:'Resource',
  table:'Records to complete',open:'Open record',empty:'There are no findings to resolve on visible records.',
  reviewCosts:'Verify cost sources before using them in valuation.',
  updateRecord:'Open the relevant record to review and fill in the flagged fields.',
 },
} as const;

export function HrOverviewQualityAlerts({findings,missingCost,complete,people,organizationReference}:{
 findings:ReturnType<typeof hrOverviewAlertFindings>;
 missingCost:number;
 complete:number|null;
 people:number;
 organizationReference:string;
}){
 const locale=useP6SelectorLanguage()==='EN'?'en':'fr';
 const copy=alertCopy[locale];
 const counts=new Map(hrOverviewAlertKinds.map(kind=>[kind,0]));
 for(const finding of findings)counts.set(finding.kind,(counts.get(finding.kind)??0)+1);
 const categories=[...hrOverviewAlertKinds.map(kind=>({key:kind,label:copy[kind],value:counts.get(kind)??0})),
  {key:'cost',label:copy.cost,value:missingCost}];
 const count=(value:number)=>formatP6Number(value,{locale,precision:0});
 const metrics=[
  {label:copy.people,value:count(people)},
  {label:copy.findings,value:count(findings.length+missingCost)},
  {label:copy.completion,value:complete===null?'—':`${formatP6Number(complete,{locale,precision:1})} %`},
 ];

 return <div className="space-y-5">
  <GoldenAlertsShell columns={[
   {key:'summary',title:copy.summary,semantic:'alert-summary',icon:BellRing,content:<dl className="space-y-3">
    {metrics.map(row=><div key={row.label} className="flex items-start justify-between gap-3 text-sm">
     <dt>{row.label}</dt><dd className="font-semibold">{row.value}</dd>
    </div>)}
   </dl>},
   {key:'alerts',title:copy.alerts,semantic:'alert',icon:AlertTriangle,content:<dl className="space-y-3">
    {categories.map(row=><div key={row.key} className="flex items-start justify-between gap-3 text-sm">
     <dt>{row.label}</dt><dd className="font-semibold">{count(row.value)}</dd>
    </div>)}
   </dl>},
   {key:'recommendations',title:copy.recommendations,semantic:'recommendation',icon:Lightbulb,
    content:findings.length||missingCost?<ul className="space-y-3 text-sm">
     {findings.length>0&&<li>{copy.updateRecord}</li>}
     {missingCost>0&&<li>{copy.reviewCosts}</li>}
    </ul>:<P6EmptyState title={copy.empty}/>},
  ]}/>
  <ResourceDataTable label={copy.table} rows={findings} contextKey="hr-overview-alerts" emptyTitle={copy.empty} columns={[
   {key:'employee',label:copy.person,value:row=>row.employeeName},
   {key:'finding',label:copy.alerts,value:row=>copy[row.kind]},
  ]} actions={row=>{
   const href=hrOverviewAlertResourceHref(organizationReference,row.employeeId);
   return href?<Link prefetch={false} href={href} className={goldenSecondaryButtonClassName}>{copy.open}</Link>:null;
  }}/>
 </div>;
}
