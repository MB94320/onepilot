'use client';
import Link from 'next/link';
import {useMemo} from 'react';
import {useSearchParams} from 'next/navigation';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6SemanticBadge} from '@/components/p6/P6Primitives';
import {formatP6Date,formatP6Metric,formatP6Number} from '@/lib/p6-ui/formatters';
import {staffingCandidateAssignmentHref,staffingCandidateDecision,staffingCandidateNeedHref,type staffingCandidateScope,type CandidateSkillMatch} from '@/lib/hr/resourceStaffingCandidates';
import {resourceWorkforceForNeed,type WorkforcePerson} from '@/lib/hr/resourceWorkforce';
import type {ResourceSources,ResourceAssignment,ResourceTimeEntry} from '@/lib/projects/resourceWorkloadEngine';

type Match=CandidateSkillMatch&{staffing_need_title:string;employee_id:string;full_name:string;remaining:number|null;qualification:ReturnType<typeof staffingCandidateScope>};

const candidatesCopy={
 fr:{title:'Candidats Staffing',resource:'Ressource',need:'Besoin',from:'Début',to:'Fin',demand:'Besoin initial (h)',remaining:'Reste à couvrir (h)',capacity:'Capacité nette (h)',assigned:'Affecté (h)',available:'Mobilisable (h)',skills:'Compétences validées',diagnostic:'Compatibilité',unknown:'Non renseigné',needLink:'Ouvrir le besoin',noCandidate:'Aucun candidat accessible dans ce périmètre.',prepareAssignment:'Préparer une affectation',assignments:'Consulter les affectations du besoin',
  legend:'Le reste à couvrir déduit les heures des affectations planifiées, confirmées ou actives liées à ce besoin. La disponibilité tient compte des engagements tous projets confondus sur la même période. Comparez ensuite le rythme par jour. Seules les compétences validées encore valides à la fin du besoin couvrent une exigence.',
  demandUnknown:'Volume du besoin non vérifiable',remainingUnknown:'Reste à couvrir non vérifiable',needCovered:'Aucun reste à couvrir',capacityUnknown:'Disponibilité non calculable',notEligible:'Ressource non mobilisable',capacityGap:'Disponibilité inférieure au reste à couvrir',capacityCovered:'Disponibilité suffisante pour le reste à couvrir',noRequirements:'Aucune exigence de compétence renseignée',skillUnknown:'Couverture des compétences non vérifiable',skillGap:'Compétences validées insuffisantes',skillCovered:'Compétences validées suffisantes'},
 en:{title:'Staffing candidates',resource:'Resource',need:'Staffing need',from:'Start',to:'End',demand:'Initial demand (h)',remaining:'Remaining demand (h)',capacity:'Net capacity (h)',assigned:'Assigned (h)',available:'Available (h)',skills:'Validated skills',diagnostic:'Fit',unknown:'Not provided',needLink:'Open staffing need',noCandidate:'No candidate is accessible in this scope.',prepareAssignment:'Prepare assignment',assignments:'View assignments for this need',
  legend:'Remaining demand deducts the hours of planned, confirmed or active assignments linked to this need. Availability accounts for commitments across all projects over the same period. Review the daily workload separately. Only validated skills that remain valid through the end of the need count towards its requirements.',
  demandUnknown:'Demand hours could not be verified',remainingUnknown:'Remaining demand could not be verified',needCovered:'No remaining demand',capacityUnknown:'Availability could not be calculated',notEligible:'Resource is not eligible for staffing',capacityGap:'Available hours fall short of remaining demand',capacityCovered:'Available hours meet remaining demand',noRequirements:'No skill requirements recorded',skillUnknown:'Skill coverage could not be verified',skillGap:'Validated skills fall short of requirements',skillCovered:'Validated skills meet requirements'},
} as const;

/** Measure the exact need period using all authorized commitments. */
export function ResourceStaffingCandidates({matches,people,sources,assignments,actual,orgId,organizationId,contextReady}:{
 matches:readonly Match[];people:readonly WorkforcePerson[];sources:ResourceSources;
 assignments:readonly ResourceAssignment[];actual:readonly ResourceTimeEntry[];orgId:string;organizationId:string;contextReady:boolean;
}){
 const cap=useResourceCapabilities();
 const search=useSearchParams();
 const tenant=useP6Tenant();
 const locale=useP6SelectorLanguage()==='EN'?'en':'fr';
 const copy=candidatesCopy[locale];
 const readScoped=contextReady&&cap.canRead&&!tenant.loading&&!tenant.switching&&!tenant.error&&tenant.active?.id===organizationId
  &&(tenant.active?.id===orgId||tenant.active?.slug===orgId)&&tenant.allowedModules.includes('resources');
 const rows=useMemo(()=>{
  const persons=new Map(people.map(person=>[person.id,person]));
  const cache=new Map<string,ReturnType<typeof resourceWorkforceForNeed>>();
  return matches.filter(match=>match.organization_id===organizationId).map(match=>{
   const person=match.qualification.scope?persons.get(match.employee_id):undefined;
   const key=JSON.stringify([match.employee_id,match.start_date,match.end_date]);
   if(person&&!cache.has(key))cache.set(key,resourceWorkforceForNeed(person,match.start_date,match.end_date,sources,assignments,actual));
   const measured=cache.get(key)??null;
   const decision=staffingCandidateDecision(match.qualification,measured,match.remaining);
   return {...match,id:`${match.staffing_need_id}:${match.employee_id}`,measured,decision};
  });
 },[matches,people,sources,assignments,actual,organizationId]);
 const diagnostic=(row:typeof rows[number])=>`${copy[row.decision.capacity]} · ${copy[row.decision.skill]}`;
 const hours=(value:number|null)=>formatP6Metric(value,{unit:'hours',locale,precision:2});
 const date=(value:string)=>formatP6Date(value,{locale});
 const activity=(row:typeof rows[number])=>{
  if(!row.decision.scope||!readScoped)return null;
  const scope=new URLSearchParams(search.toString());
  const href=staffingCandidateNeedHref(orgId,row.decision.scope,'needs',scope);
  const assignmentsHref=staffingCandidateNeedHref(orgId,row.decision.scope,'assignments',scope);
  const canPrepare=cap.canWrite&&row.measured?.eligible===true;
  const prepareHref=canPrepare?staffingCandidateAssignmentHref(orgId,row,scope,matches):null;
  return <div className="flex flex-wrap gap-2">
   {href&&<Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.needLink}</Link>}
   {assignmentsHref&&<Link href={assignmentsHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.assignments}</Link>}
   {prepareHref&&<Link href={prepareHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.prepareAssignment}</Link>}
  </div>;
 };
 return <P6DataTable label={copy.title} rows={rows} contextKey="staffing-candidates" canCopy={cap.canExport} canExport={cap.canExport}
  legend={copy.legend} emptyTitle={copy.noCandidate} actions={activity} columns={[
   {key:'resource',label:copy.resource,value:r=>r.full_name,filter:{kind:'text'}},
   {key:'need',label:copy.need,value:r=>r.staffing_need_title,filter:{kind:'text'}},
   {key:'from',label:copy.from,value:r=>r.start_date,render:r=>date(r.start_date),secondary:true},
   {key:'to',label:copy.to,value:r=>r.end_date,render:r=>date(r.end_date),secondary:true},
   {key:'demand',label:copy.demand,value:r=>r.decision.demand,render:r=>hours(r.decision.demand)},
   {key:'remaining',label:copy.remaining,value:r=>r.decision.remaining,render:r=>hours(r.decision.remaining),filter:{kind:'number'}},
   {key:'capacity',label:copy.capacity,value:r=>r.measured?.capacity??null,render:r=>hours(r.measured?.capacity??null),secondary:true},
   {key:'assigned',label:copy.assigned,value:r=>r.measured?.assigned??null,render:r=>hours(r.measured?.assigned??null),secondary:true},
   {key:'available',label:copy.available,value:r=>r.measured?.mobilisable??null,render:r=>hours(r.measured?.mobilisable??null)},
   {key:'skills',label:copy.skills,value:r=>r.decision.required&&r.decision.matched!==null
    ?`${formatP6Number(r.decision.matched,{locale})}/${formatP6Number(r.decision.required,{locale})}`:copy.unknown},
   {key:'diagnostic',label:copy.diagnostic,value:diagnostic,render:r=><P6SemanticBadge label={diagnostic(r)} tone="neutral"/>,filter:{kind:'text'}},
  ]}
  renderCard={r=><article className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">{r.full_name}</h3>
   <p className="text-sm">{r.staffing_need_title} · {date(r.start_date)} → {date(r.end_date)}</p>
   <p className="text-sm">{copy.demand} {hours(r.decision.demand)} · {copy.remaining} {hours(r.decision.remaining)} · {copy.available} {hours(r.measured?.mobilisable??null)}</p>
   <p className="text-sm">{diagnostic(r)}</p>
   {activity(r)}
  </article>}
 />;
}
