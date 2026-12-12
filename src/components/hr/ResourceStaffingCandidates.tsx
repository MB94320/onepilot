'use client';
import Link from 'next/link';
import {useMemo} from 'react';
import {useSearchParams} from 'next/navigation';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6Drawer,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {formatP6Date,formatP6Metric,formatP6Number} from '@/lib/p6-ui/formatters';
import {compareStaffingCandidateMissions,readStaffingCandidateNeed,staffingBackupDefaults,staffingCandidateAssignmentHref,staffingCandidateDecision,staffingCandidateMissionFit,staffingCandidateNeedHref,staffingCandidateWithinPeriod,type staffingCandidateScope,type CandidateSkillMatch} from '@/lib/hr/resourceStaffingCandidates';
import {useWorkspaceQuery} from '@/components/p6/useWorkspaceQuery';
import {compareStaffingScoreEvidence,staffingCandidateScore,staffingScoreCriteria,staffingScoreDefaultWeights,type StaffingProfileEvidence} from '@/lib/hr/resourceStaffingScore';
import {staffingNeedCopy} from '@/lib/hr/staffingNeedCopy';
import {resourceWorkforceForNeed,type WorkforcePerson} from '@/lib/hr/resourceWorkforce';
import {staffingBackupCandidates,type BackupAssignment} from '@/lib/hr/resourceStaffingBackups';
import {staffingWorkDemandFit} from '@/lib/hr/staffingWorkDemand';
import type {ResourceSources,ResourceTimeEntry} from '@/lib/projects/resourceWorkloadEngine';

type Match=CandidateSkillMatch&{staffing_need_title:string;employee_id:string;full_name:string;remaining:number|null;qualification:ReturnType<typeof staffingCandidateScope>};

const candidatesCopy={
 fr:{title:'Candidats Staffing',resourceTitle:'Besoins pour cette ressource',resourceEmpty:'Aucun besoin avec une couverture de capacité et de compétences vérifiable sur cette période.',resourceLegend:'Les besoins sont proposés par priorité puis date de début. À priorité et date égales, les points vérifiés puis le poids vérifié départagent les besoins avant le solde d’heures. Le solde tient compte du reste à couvrir sur toute la période. Vérifiez les critères signalés avant l’affectation.',hoursAfter:'Solde après proposition (h)',resource:'Ressource',need:'Besoin',from:'Début',to:'Fin',demand:'Besoin initial (h)',remaining:'Reste à couvrir (h)',capacity:'Capacité nette (h)',assigned:'Affecté (h)',available:'Mobilisable (h)',skills:'Compétences validées',diagnostic:'Compatibilité',unknown:'Non renseigné',needLink:'Ouvrir le besoin',noCandidate:'Aucun candidat accessible dans ce périmètre.',prepareAssignment:'Préparer une affectation',assignments:'Consulter les affectations du besoin',
  legend:'Le reste à couvrir déduit les heures des affectations planifiées, confirmées ou actives liées à ce besoin. La disponibilité tient compte des engagements tous projets confondus sur la même période. Comparez ensuite le rythme par jour. Seules les compétences validées encore valides à la fin du besoin couvrent une exigence.',
  demandUnknown:'Volume du besoin non vérifiable',remainingUnknown:'Reste à couvrir non vérifiable',needCovered:'Aucun reste à couvrir',capacityUnknown:'Disponibilité non calculable',notEligible:'Ressource non mobilisable',capacityGap:'Disponibilité inférieure au reste à couvrir',capacityCovered:'Disponibilité suffisante pour le reste à couvrir',noRequirements:'Aucune exigence de compétence renseignée',skillUnknown:'Couverture des compétences non vérifiable',skillGap:'Compétences validées insuffisantes',skillCovered:'Compétences validées suffisantes'},
 en:{title:'Staffing candidates',resourceTitle:'Staffing needs for this resource',resourceEmpty:'No need with verified capacity and skill coverage in this period.',resourceLegend:'Suggested needs are ordered by priority, then start date. For the same priority and date, verified points and then verified weight take precedence over hours left. Hours left account for uncovered demand over the whole period. Check any criteria flagged for review before assigning.',hoursAfter:'Hours left after proposed assignment',resource:'Resource',need:'Staffing need',from:'Start',to:'End',demand:'Initial demand (h)',remaining:'Remaining demand (h)',capacity:'Net capacity (h)',assigned:'Assigned (h)',available:'Available (h)',skills:'Validated skills',diagnostic:'Fit',unknown:'Not provided',needLink:'Open staffing need',noCandidate:'No candidate is accessible in this scope.',prepareAssignment:'Prepare assignment',assignments:'View assignments for this need',
  legend:'Remaining demand deducts the hours of planned, confirmed or active assignments linked to this need. Availability accounts for commitments across all projects over the same period. Review the daily workload separately. Only validated skills that remain valid through the end of the need count towards its requirements.',
  demandUnknown:'Demand hours could not be verified',remainingUnknown:'Remaining demand could not be verified',needCovered:'No remaining demand',capacityUnknown:'Availability could not be calculated',notEligible:'Resource is not eligible for staffing',capacityGap:'Available hours fall short of remaining demand',capacityCovered:'Available hours meet remaining demand',noRequirements:'No skill requirements recorded',skillUnknown:'Skill coverage could not be verified',skillGap:'Validated skills fall short of requirements',skillCovered:'Validated skills meet requirements'},
} as const;

const scoreCopy={
 fr:{
  label:'Score de compatibilité',
  weights:'Pondérations du score',
  weightsHelp:'Saisissez un poids entier de 0 à 100 pour chaque critère. L’évaluation les ramène sur 100. Un poids nul écarte le critère du score sans changer les règles d’affectation.',
  apply:'Appliquer les pondérations',
  reset:'Rétablir les poids initiaux',
  invalid:'Indiquez au moins un poids positif pour les critères applicables.',
  unavailable:'Score indisponible',
  depth:'Points vérifiés',
  coverage:'Poids vérifié',
  notApplicable:'Sans exigence',
  unverified:'À vérifier',
  criteria:{skills:'Compétences',availability:'Disponibilité',role:'Métier et fonction',mobility:'Mobilité',economics:'Économie'},
 },
 en:{
  label:'Compatibility score',
  weights:'Score weights',
  weightsHelp:'Enter a whole number from 0 to 100 for each criterion. The evaluation normalizes the weights to 100. A zero weight excludes the criterion from the score and keeps assignment rules in effect.',
  apply:'Apply weights',
  reset:'Reset default weights',
  invalid:'Enter at least one positive weight for the applicable criteria.',
  unavailable:'Score unavailable',
  depth:'Verified points',
  coverage:'Verified weight',
  notApplicable:'No requirement',
  unverified:'Needs verification',
  criteria:{skills:'Skills',availability:'Availability',role:'Job and function',mobility:'Mobility',economics:'Economics'},
 },
} as const;

const backupCopy={
 fr:{
  compare:'Comparer des remplaçants',
  title:'Remplaçants proposés',
  reference:'Candidat de référence',
  unavailable:'La référence sélectionnée est indisponible sur ce besoin.',
  empty:'Aucun autre candidat avec les compétences et la disponibilité vérifiables pour ce besoin.',
  clear:'Fermer la comparaison',
  guidance:'Ces propositions ne réservent aucune heure. Vérifiez les autres contraintes avant toute affectation.',
 },
 en:{
  compare:'Compare backups',
  title:'Suggested backups',
  reference:'Reference candidate',
  unavailable:'The selected reference candidate is unavailable for this need.',
  empty:'No other candidate has verified skills and availability for this need.',
  clear:'Close comparison',
  guidance:'Suggestions reserve no hours. Review other requirements before making an assignment.',
 },
} as const;
const workCopy={
 fr:{invalid:'Programmation incohérente avec le besoin',unverified:'Créneaux et déplacements à vérifier',blocked:'Créneau ou mobilité incompatible',verified:'Créneaux et déplacements vérifiés',travel:'minutes de déplacement'},
 en:{invalid:'Schedule conflicts with the need',unverified:'Time windows and travel need verification',blocked:'Time window or mobility prevents the assignment',verified:'Time windows and travel verified',travel:'minutes of travel'},
} as const;
const scoreWeightAliases={
 skills:'staffingScoreSkills',
 availability:'staffingScoreAvailability',
 role:'staffingScoreRole',
 mobility:'staffingScoreMobility',
 economics:'staffingScoreEconomics',
};
/** Measure the exact need period using all authorized commitments. */
export function ResourceStaffingCandidates({matches,people,sources,assignments,actual,orgId,organizationId,contextReady,period,resourceId,projects,profiles}:{
 matches:readonly Match[];people:readonly WorkforcePerson[];sources:ResourceSources;
 assignments:readonly BackupAssignment[];actual:readonly ResourceTimeEntry[];orgId:string;organizationId:string;contextReady:boolean;
 period:{from:string;to:string};resourceId:string|null;
 projects:readonly {id:string;organization_id:string;code:string;name:string}[];
 profiles:ReadonlyMap<string,StaffingProfileEvidence>;
}){
 const cap=useResourceCapabilities();
 const search=useSearchParams();
 const tenant=useP6Tenant();
 const language=useP6SelectorLanguage();
 const locale=language==='EN'?'en':'fr';
 const copy=candidatesCopy[locale];
 const scoring=scoreCopy[locale];
 const backups=backupCopy[locale];
 const [,setBackup]=useWorkspaceQuery(staffingBackupDefaults);
 const [weights,setWeights]=useWorkspaceQuery(staffingScoreDefaultWeights,scoreWeightAliases);
 const needCopy=staffingNeedCopy(language);
 const priorities:Record<string,string>=needCopy.priorities;
 const projectLabels=useMemo(()=>new Map(projects.filter(project=>project.organization_id===organizationId).map(project=>[project.id,[project.code,project.name].filter(Boolean).join(' · ')])),[projects,organizationId]);
 const readScoped=contextReady&&cap.canRead&&!tenant.loading&&!tenant.switching&&!tenant.error&&tenant.active?.id===organizationId
  &&(tenant.active?.id===orgId||tenant.active?.slug===orgId)&&tenant.allowedModules.includes('resources');
 const rows=useMemo(()=>{
  if(resourceId&&!readScoped)return [];
  const persons=new Map(people.map(person=>[person.id,person]));
  const cache=new Map<string,ReturnType<typeof resourceWorkforceForNeed>>();
  const candidates=matches.filter(match=>match.organization_id===organizationId&&(!resourceId||match.employee_id===resourceId)).map(match=>{
   const need=match.qualification.scope;
   const person=need?persons.get(match.employee_id):undefined;
   const key=JSON.stringify([match.employee_id,match.start_date,match.end_date]);
   if(person&&!cache.has(key)){
    const periodCovered=staffingCandidateWithinPeriod(need,period,match.employee_id,assignments);
    cache.set(key,periodCovered?resourceWorkforceForNeed(person,match.start_date,match.end_date,sources,assignments,actual):null);
   }
   const measured=person?cache.get(key)??null:null;
   const work=staffingWorkDemandFit(need,organizationId,match.employee_id,readScoped?match.workWindowEvidence:undefined);
   const decision=staffingCandidateDecision(match.qualification,measured,match.remaining,work);
   const mission=resourceId?staffingCandidateMissionFit(decision,measured?.mobilisable??null):null;
   const score=readScoped?staffingCandidateScore(decision,profiles.get(match.employee_id)??null,weights):null;
   return {...match,id:`${match.staffing_need_id}:${match.employee_id}`,measured,decision,mission,score};
  });
  return resourceId?candidates.flatMap(candidate=>candidate.mission?[{...candidate,mission:candidate.mission}]:[])
   .sort((a,b)=>compareStaffingCandidateMissions(a.mission,b.mission,compareStaffingScoreEvidence(a.score,b.score))):candidates;
 },[matches,people,sources,assignments,actual,organizationId,period,resourceId,readScoped,profiles,weights]);
 const hoursAfter=(row:typeof rows[number])=>row.mission?.hoursAfter??null;
 const backupNeed=readStaffingCandidateNeed(search).scope;
 const backupReferences=search.getAll('staffingBackupFor');
 const backupSelection=readScoped&&backupNeed&&backupReferences.length===1
  ?staffingBackupCandidates({candidates:rows,assignments,organizationId,scope:backupNeed,referenceId:backupReferences[0]}):null;
 const diagnostic=(row:typeof rows[number])=>{
  const {work,capacity,skill}=row.decision;
  const summary=`${copy[capacity]} · ${copy[skill]}`;
  if(!work||work.state==='period')return summary;
  const labels=workCopy[locale];
  return `${summary} · ${labels[work.state]}${work.travelMinutes===null?'':` · ${formatP6Number(work.travelMinutes,{locale})} ${labels.travel}`}`;
 };
 const hours=(value:number|null)=>formatP6Metric(value,{unit:'hours',locale,precision:2});
 const date=(value:string)=>formatP6Date(value,{locale});
 const scoreNumber=(value:number)=>formatP6Number(value,{locale,precision:1});
 const scoreSummary=(row:typeof rows[number])=>{
  const score=row.score;
  if(!score?.configured)return score?scoring.invalid:scoring.unavailable;
  if(score.provenPoints===null||score.coverage===null)return scoring.unavailable;
  if(score.complete)return `${scoreNumber(score.provenPoints)}/100`;
  return `${scoring.depth} ${scoreNumber(score.provenPoints)}/100 · ${scoring.coverage} ${scoreNumber(score.coverage)} %`;
 };
 const scoreDetails=(row:typeof rows[number])=>row.score?.configured
  ?<details className="space-y-2">
    <summary className="cursor-pointer">{scoreSummary(row)}</summary>
    <ul className="space-y-1">
     {row.score.breakdown.map(criterion=><li key={criterion.key}>
      {scoring.criteria[criterion.key]} · {criterion.state==='notApplicable'?scoring.notApplicable
       :criterion.normalizedWeight===null?scoring.unverified
       :`${criterion.points===null?scoring.unverified:scoreNumber(criterion.points)} / ${scoreNumber(criterion.normalizedWeight)}`}
     </li>)}
    </ul>
   </details>:scoreSummary(row);
 const weightControls=readScoped?<details className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
  <summary className="cursor-pointer text-sm font-medium">{scoring.weights}</summary>
  <form className="mt-3 space-y-3" key={staffingScoreCriteria.map(key=>weights[key]).join('/')} onSubmit={event=>{
   event.preventDefault();
   const form=new FormData(event.currentTarget);
   setWeights(Object.fromEntries(staffingScoreCriteria.map(key=>[key,String(form.get(key)??'')])));
  }}>
   <p className="text-sm">{scoring.weightsHelp}</p>
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
    {staffingScoreCriteria.map(key=><label key={key} className="space-y-1 text-sm">
     <span>{scoring.criteria[key]}</span>
     <input className={goldenInputClassName} name={key} type="number" min={0} max={100} step={1} required defaultValue={weights[key]}/>
    </label>)}
   </div>
   <div className="flex flex-wrap gap-2">
    <P6Button type="submit">{scoring.apply}</P6Button>
    <P6Button onClick={()=>setWeights(Object.fromEntries(staffingScoreCriteria.map(key=>[key,''])))}>{scoring.reset}</P6Button>
   </div>
  </form>
 </details>:null;
 const backupPanel=readScoped&&backupNeed&&backupReferences.length>0?<P6Drawer title={backups.title}
  subtitle={backupSelection?.anchor.staffing_need_title} size="standard"
  onClose={()=>setBackup(staffingBackupDefaults)}
  footer={<P6Button onClick={()=>setBackup(staffingBackupDefaults)}>{backups.clear}</P6Button>}>
  {!backupSelection?<p>{backups.unavailable}</p>:<>
   <p>{backups.reference} · {backupSelection.anchor.full_name}</p>
   <p className="mt-1">{backupSelection.alternatives.length?backups.guidance:backups.empty}</p>
   <ol className="mt-3 space-y-3">
    {backupSelection.alternatives.map(({candidate,hoursAfter})=>{
     const prepareHref=cap.canWrite&&!candidate.decision.scope?.work?staffingCandidateAssignmentHref(orgId,candidate,new URLSearchParams(search.toString()),matches):null;
     return <li key={candidate.employee_id} className="flex flex-wrap items-center justify-between gap-2">
      <div>
       <p className="font-medium">{candidate.full_name}</p>
       <p>{copy.available} {hours(candidate.measured?.mobilisable??null)} · {copy.hoursAfter} {hours(hoursAfter)}</p>
      </div>
      {prepareHref&&<Link href={prepareHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.prepareAssignment}</Link>}
     </li>;
    })}
   </ol>
  </>}
 </P6Drawer>:null;
 const activity=(row:typeof rows[number])=>{
  if(!row.decision.scope||!readScoped)return null;
  const scope=new URLSearchParams(search.toString());
  const href=staffingCandidateNeedHref(orgId,row.decision.scope,'needs',scope);
  const assignmentsHref=staffingCandidateNeedHref(orgId,row.decision.scope,'assignments',scope);
  const canPrepare=cap.canWrite&&row.measured?.eligible===true&&!row.decision.scope.work;
  const prepareHref=canPrepare?staffingCandidateAssignmentHref(orgId,row,scope,matches):null;
  return <div className="flex flex-wrap gap-2">
   {href&&<Link href={href} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.needLink}</Link>}
   {assignmentsHref&&<Link href={assignmentsHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.assignments}</Link>}
   {backupNeed&&<P6Button onClick={()=>setBackup({staffingBackupFor:row.employee_id})}>{backups.compare}</P6Button>}
   {prepareHref&&<Link href={prepareHref} prefetch={false} className={goldenSecondaryButtonClassName}>{copy.prepareAssignment}</Link>}
  </div>;
 };
 return <div className="space-y-3">{backupPanel}{weightControls}<P6DataTable label={resourceId?copy.resourceTitle:copy.title} rows={rows} contextKey={resourceId?"staffing-resource-missions":"staffing-candidates"} canCopy={cap.canExport} canExport={cap.canExport}
  legend={resourceId?`${date(period.from)} → ${date(period.to)} · ${copy.resourceLegend}`:copy.legend} emptyTitle={resourceId?copy.resourceEmpty:copy.noCandidate} actions={activity} columns={[
   {key:'resource',label:copy.resource,value:r=>r.full_name,filter:{kind:'text'}},
   {key:'need',label:copy.need,value:r=>r.staffing_need_title,filter:{kind:'text'}},
   ...(resourceId?[
    {key:'project',label:needCopy.project,value:(r:typeof rows[number])=>projectLabels.get(r.project_id)??null},
    {key:'priority',label:needCopy.priority,value:(r:typeof rows[number])=>priorities[r.decision.scope?.priority??'']??null},
    {key:'hoursAfter',label:copy.hoursAfter,value:hoursAfter,render:(r:typeof rows[number])=>hours(hoursAfter(r))},
   ]:[]),
   {key:'from',label:copy.from,value:r=>r.start_date,render:r=>date(r.start_date),secondary:true},
   {key:'to',label:copy.to,value:r=>r.end_date,render:r=>date(r.end_date),secondary:true},
   {key:'demand',label:copy.demand,value:r=>r.decision.demand,render:r=>hours(r.decision.demand)},
   {key:'remaining',label:copy.remaining,value:r=>r.decision.remaining,render:r=>hours(r.decision.remaining),filter:{kind:'number'}},
   {key:'capacity',label:copy.capacity,value:r=>r.measured?.capacity??null,render:r=>hours(r.measured?.capacity??null),secondary:true},
   {key:'assigned',label:copy.assigned,value:r=>r.measured?.assigned??null,render:r=>hours(r.measured?.assigned??null),secondary:true},
   {key:'available',label:copy.available,value:r=>r.measured?.mobilisable??null,render:r=>hours(r.measured?.mobilisable??null)},
   {key:'skills',label:copy.skills,value:r=>r.decision.required&&r.decision.matched!==null
    ?`${formatP6Number(r.decision.matched,{locale})}/${formatP6Number(r.decision.required,{locale})}`:copy.unknown},
   {key:'score',label:scoring.label,value:scoreSummary,render:scoreDetails,sortable:false},
   {key:'diagnostic',label:copy.diagnostic,value:diagnostic,render:r=><P6SemanticBadge label={diagnostic(r)} tone="neutral"/>,filter:{kind:'text'}},
  ]}
  renderCard={r=><article className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">{r.full_name}</h3>
   <p className="text-sm">{r.staffing_need_title} · {date(r.start_date)} → {date(r.end_date)}</p>
   {resourceId&&<p className="text-sm">{[projectLabels.get(r.project_id),priorities[r.decision.scope?.priority??'']].filter(Boolean).join(' · ')}</p>}
   <p className="text-sm">{copy.demand} {hours(r.decision.demand)} · {copy.remaining} {hours(r.decision.remaining)} · {copy.available} {hours(r.measured?.mobilisable??null)}</p>
   {resourceId&&<p className="text-sm">{copy.hoursAfter} {hours(hoursAfter(r))}</p>}
   <p className="text-sm">{diagnostic(r)}</p>
   {scoreDetails(r)}
   {activity(r)}
  </article>}
 /></div>;
}
