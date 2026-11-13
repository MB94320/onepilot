'use client';
import {useMemo} from 'react';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {useResourceCapabilities} from './ResourceCapabilities';
import {P6SemanticBadge} from '@/components/p6/P6Primitives';
import {resourceWorkforceForNeed,type WorkforcePerson} from '@/lib/hr/resourceWorkforce';
import type {ResourceSources,ResourceAssignment,ResourceTimeEntry} from '@/lib/projects/resourceWorkloadEngine';

type Match={staffing_need_id:string;staffing_need_title:string;employee_id:string;full_name:string;start_date:string;end_date:string;requested_hours:number;skill_match_rate:number|null;matched_skill_count:number;required_skill_count:number};
const hours=(n:number|null)=>n===null||!Number.isFinite(n)?'Non renseigné':`${n.toLocaleString('fr-FR',{maximumFractionDigits:2})} h`;
/** Skill coverage is not availability. Measure the exact need period using the
 * same canonical engine and ALL commitments, never only this project's load. */
export function ResourceStaffingCandidates({matches,people,sources,assignments,actual}:{matches:Match[];people:WorkforcePerson[];sources:ResourceSources;assignments:ResourceAssignment[];actual:ResourceTimeEntry[]}){
 const cap=useResourceCapabilities();
 const rows=useMemo(()=>{
  const persons=new Map(people.map(p=>[p.id,p]));
  const cache=new Map<string,ReturnType<typeof resourceWorkforceForNeed>>();
  return matches.map(match=>{
   const person=persons.get(match.employee_id),key=`${match.employee_id}:${match.start_date}:${match.end_date}`;
   let measured=cache.get(key);
   if(person&&!cache.has(key)){measured=resourceWorkforceForNeed(person,match.start_date,match.end_date,sources,assignments,actual);cache.set(key,measured);}
   const reasons=[!person?'Ressource non accessible':measured&&!measured.eligible?'Statut non mobilisable':null,
    !measured||measured.mobilisable===null?measured?.reason??'Période ou disponibilité non calculable':measured.mobilisable<match.requested_hours?'Volume disponible inférieur au besoin':null,
    match.required_skill_count===0?'Exigences de compétence non renseignées':match.skill_match_rate===null?'Couverture de compétence non calculable':match.skill_match_rate<1?'Compétences validées insuffisantes':null].filter(Boolean);
   return {...match,id:`${match.staffing_need_id}:${match.employee_id}`,measured,diagnostic:reasons.length?reasons.join(' · '):'Volume et compétences couverts · vérifier le rythme du besoin'};
  });
 },[matches,people,sources,assignments,actual]);
 return <P6DataTable label="Candidats Staffing" rows={rows} contextKey="staffing-candidates" canCopy={cap.canExport} canExport={cap.canExport}
  legend="Disponibilité calculée sur la période exacte du besoin, tous projets confondus. Un volume compatible ne prouve pas la compatibilité de chaque journée. Une déclaration non validée ne couvre pas une exigence."
  columns={[
   {key:'resource',label:'Ressource',value:r=>r.full_name,filter:{kind:'text'}},
   {key:'need',label:'Besoin',value:r=>r.staffing_need_title,filter:{kind:'text'}},
   {key:'from',label:'Début',value:r=>r.start_date,secondary:true},{key:'to',label:'Fin',value:r=>r.end_date,secondary:true},
   {key:'demand',label:'Besoin (h)',value:r=>r.requested_hours,render:r=>hours(r.requested_hours)},
   {key:'capacity',label:'Capacité nette (h)',value:r=>r.measured?.capacity??null,render:r=>hours(r.measured?.capacity??null),secondary:true},
   {key:'assigned',label:'Affecté (h)',value:r=>r.measured?.assigned??null,render:r=>hours(r.measured?.assigned??null),secondary:true},
   {key:'available',label:'Mobilisable (h)',value:r=>r.measured?.mobilisable??null,render:r=>hours(r.measured?.mobilisable??null)},
   {key:'skills',label:'Compétences validées',value:r=>r.required_skill_count?`${r.matched_skill_count}/${r.required_skill_count}`:'Non renseignées'},
   {key:'diagnostic',label:'Compatibilité',value:r=>r.diagnostic,render:r=><P6SemanticBadge label={r.diagnostic} tone="neutral"/>,filter:{kind:'text'}},
  ]}
  renderCard={r=><article className="space-y-3 rounded-lg border p-4"><h3 className="font-semibold">{r.full_name}</h3><p className="text-sm">{r.staffing_need_title} · {r.start_date} → {r.end_date}</p><p className="text-sm">Besoin {hours(r.requested_hours)} · mobilisable {hours(r.measured?.mobilisable??null)}</p><p className="text-sm">{r.diagnostic}</p></article>}
 />;
}
