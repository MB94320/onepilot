'use client';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6Button,P6EmptyState} from '@/components/p6/P6Primitives';
import {P6WorldChoropleth} from '@/components/p6/P6WorldChoropleth';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {createClient} from '@/lib/supabase/client';
import {useAuth} from '@/lib/AuthContext';
import {resourceSkillAssessmentIndex,resourceSkillLevel,resourceSkillValidation} from '@/lib/hr/resourceSkills';
import type {ResourceSkillMatrixAssessment} from '@/lib/hr/resourceSkillMatrixPresentation';
import {resolveP6Country,type P6GeographicMeasure} from '@/lib/p6-ui/worldGeography';

type ProfessionalSite={id:string;site:{country_code:string|null}|null};
type Skill={id:string;is_active?:boolean|null;archived_at?:string|null};
const minimumGroupSize=5;
const sourceLimit=500;

export function resourceSkillProfessionalCoverage(
 people:readonly {id:string}[],
 sites:readonly ProfessionalSite[],
 assessments:readonly ResourceSkillMatrixAssessment[],
 catalog:readonly Skill[],
):{measures:P6GeographicMeasure[];partial:boolean}{
 const population=new Set(people.map(person=>person.id));
 const countryByPerson=new Map<string,string>();
 for(const record of sites){
  const country=resolveP6Country(record.site?.country_code)?.alpha3;
  if(country&&population.has(record.id))countryByPerson.set(record.id,country);
 }
 const activeSkills=new Set(catalog.filter(skill=>skill.is_active!==false&&!skill.archived_at).map(skill=>skill.id));
 const index=resourceSkillAssessmentIndex(assessments);
 const proven=new Set<string>();
 for(const assessment of index.values()){
  if(!assessment?.employee_id||!assessment.canonical_skill_id||!activeSkills.has(assessment.canonical_skill_id))continue;
  const level=resourceSkillLevel(assessment.current_level);
  if(level!==null&&level>0&&resourceSkillValidation(assessment).validated)proven.add(assessment.employee_id);
 }
 const counts=new Map<string,{cohort:number;proven:number}>();
 for(const [employeeId,country] of countryByPerson){
  const group=counts.get(country)??{cohort:0,proven:0};
  group.cohort++;
  if(proven.has(employeeId))group.proven++;
  counts.set(country,group);
 }
 const measures:P6GeographicMeasure[]=[];
 let partial=population.size>countryByPerson.size;
 for(const [country,group] of counts){
  if(group.proven<minimumGroupSize||group.cohort-group.proven<minimumGroupSize){
   partial=true;
   continue;
  }
  measures.push({country,count:group.cohort,value:group.proven});
 }
 return {measures,partial};
}

export function ResourceSkillsMap({organizationId,people,assessments,catalog,eligible,canExport,onOpenMatrix}:{
 organizationId:string;
 people:readonly {id:string}[];
 assessments:readonly ResourceSkillMatrixAssessment[];
 catalog:readonly Skill[];
 eligible:boolean;
 canExport:boolean;
 onOpenMatrix:()=>void;
}){
 const actorId=useAuth().user?.id;
 const en=useP6SelectorLanguage()==='EN';
 const t=(fr:string,enText:string)=>en?enText:fr;
 const [open,setOpen]=useState(false);
 const query=useQuery({queryKey:['rh-skill-professional-sites',organizationId,actorId],enabled:eligible&&open&&Boolean(actorId),gcTime:0,queryFn:async({signal})=>{
  const result=await createClient().from('hr_employees')
   .select('id,site:hr_sites(country_code)',{count:'exact'})
   .eq('organization_id',organizationId).eq('is_active',true)
   .order('id').limit(sourceLimit).abortSignal(signal);
  if(result.error||result.count===null||result.count!==result.data?.length)throw Error('HR_PROFESSIONAL_SITE_SOURCE_UNAVAILABLE');
  return result.data as unknown as ProfessionalSite[];
 }});
 const coverage=eligible&&open&&actorId&&query.isSuccess&&!query.isFetching?resourceSkillProfessionalCoverage(people,query.data,assessments,catalog):null;
 const source=t('Ouvrir la matrice des compétences','Open the skills matrix');
 return <details className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700" onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary className="cursor-pointer font-medium">{t('Carte des compétences par pays du site professionnel','Skills map by workplace country')}</summary>
  {open&&<div className="mt-3 space-y-3">
   {!eligible?<p role="status">{t('Sélectionnez toutes les ressources pour consulter la carte agrégée.','Select all resources to view the aggregate map.')}</p>
   :query.isError?<P6EmptyState title={t('Sites professionnels indisponibles','Workplace sites unavailable')} action={<P6Button onClick={()=>void query.refetch()}>{t('Réessayer','Retry')}</P6Button>}/>
   :!coverage?<p role="status">{t('Lecture des sites professionnels…','Loading workplace sites…')}</p>
   :coverage.measures.length===0?<P6EmptyState title={t('Aucun groupe publiable','No reportable group')} description={t('La carte masque les groupes trop petits. Elle utilise uniquement le pays du site professionnel.','The map hides small groups and uses workplace country only.')}/>
   :<P6WorldChoropleth
      title={t('Couverture des compétences par pays','Skills coverage by country')}
      description={t('Ressources ayant au moins une compétence N1+ validée et encore valable. Seuls les pays comptant au moins cinq personnes dans chacun des deux groupes sont affichés.','Resources with at least one current, validated L1+ skill. Only countries with at least five people in each group are shown.')}
      measures={coverage.measures}
      partialSource={coverage.partial}
      metricLabel={t('Ressources avec une compétence validée','Resources with a validated skill')}
      metricFormat={{unit:'count'}}
      canExport={canExport}/>}
   <P6Button variant="secondary" onClick={onOpenMatrix}>{source}</P6Button>
  </div>}
 </details>;
}
