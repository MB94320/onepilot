'use client';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6Button,P6SemanticBadge,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {createClient} from '@/lib/supabase/client';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {resourceTutoring,resourceTutoringDecisions,type ResourceTutoring} from '@/lib/hr/resourceTutoring';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import {useResourceCapabilities} from './ResourceCapabilities';

async function references(organizationId:string){
 const db=createClient();
 const [skills,projects,people]=await Promise.all([
  resourcePagedCollection((from,to)=>db.from('hr_skill_catalog').select('id,name,code',{count:'exact'}).eq('organization_id',organizationId).order('id').range(from,to),row=>row.id),
  resourcePagedCollection((from,to)=>db.from('project_projects').select('id,name,code',{count:'exact'}).eq('organization_id',organizationId).order('id').range(from,to),row=>row.id),
  resourcePagedCollection((from,to)=>db.from('hr_employee_overview').select('id,full_name,manager_id,function_name,function_free_text',{count:'exact'}).eq('organization_id',organizationId).order('id').range(from,to),row=>row.id??''),
 ]);
 return {skills,projects,people};
}
export function ResourceTutoringFields({organizationId,employeeId,value,onChange,disabled}:{organizationId:string;employeeId:string;value:unknown;onChange:(value:ResourceTutoring)=>void;disabled:boolean}){
 const cap=useResourceCapabilities(),row=resourceTutoring(value),[search,setSearch]=useState('');
 const {data,isPending,error}=useQuery({queryKey:['rh-tutoring-references',organizationId],queryFn:()=>references(organizationId),staleTime:60000});
 if(!row)return null;
 const change=(patch:Partial<ResourceTutoring>)=>onChange({...row,...patch});
 const visible=(data?.skills??[]).filter(skill=>!row.skill_ids.includes(skill.id)&&[skill.code,skill.name].join(' ').toLocaleLowerCase().includes(search.toLocaleLowerCase())).slice(0,12);
 const skillNames=new Map(data?.skills.map(skill=>[skill.id,skill.name])??[]);
 const people=new Map(data?.people?.map(person=>[person.id,person])??[]),person=people.get(employeeId),manager=person?.manager_id?people.get(person.manager_id):undefined;
 return <fieldset className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-2 dark:border-slate-700" disabled={disabled}>
  <legend className="px-1 text-sm font-semibold">Tutorat · validation de connaissances</legend>
  <p className="text-xs text-slate-600 sm:col-span-2 dark:text-slate-300">La ressource du plan est la personne tutorée. Le responsable de l’étape est le tuteur ; dates, preuve et commentaire restent ceux de l’étape. Cette décision ne valide aucune compétence automatiquement.</p>
  <div className="sm:col-span-2"><P6PropertyGrid columns={2} items={[{label:'Personne tutorée',value:person?.full_name||(isPending?'Chargement…':'Référence non accessible')},{label:'Fonction',value:person?.function_free_text||person?.function_name||(isPending?'Chargement…':'Non renseignée')},{label:'N+1 canonique',value:person?.manager_id?manager?.full_name||'Référence non accessible':isPending?'Chargement…':'Non renseigné'},{label:'N+2 canonique',value:manager?.manager_id?people.get(manager.manager_id)?.full_name||'Référence non accessible':person?.manager_id&&!manager?'Non disponible':isPending?'Chargement…':'Non renseigné'}]}/></div>
  <label className="text-sm">Objet du tutorat<input aria-label="Objet du tutorat" maxLength={4000} className={hrInputClassName+' w-full'} value={row.objective} onChange={e=>change({objective:e.target.value})}/></label>
  <label className="text-sm">Importance<select aria-label="Importance du tutorat" className={hrSelectClassName+' w-full'} value={row.importance} onChange={e=>change({importance:e.target.value as ResourceTutoring['importance']})}><option value="normal">Courante</option><option value="important">Importante</option><option value="critical">Critique</option></select></label>
  <label className="text-sm sm:col-span-2">Connaissances attendues<textarea aria-label="Connaissances attendues du tutorat" maxLength={4000} className={hrInputClassName+' min-h-20 w-full'} value={row.expected_knowledge} onChange={e=>change({expected_knowledge:e.target.value})}/></label>
  <label className="text-sm">Projet canonique<select aria-label="Projet du tutorat" disabled={disabled||isPending||!!error} className={hrSelectClassName+' w-full'} value={row.project_id??''} onChange={e=>change({project_id:e.target.value||null})}><option value="">Sans projet lié</option>{row.project_id&&!data?.projects.some(project=>project.id===row.project_id)&&<option value={row.project_id}>{isPending?'Chargement de la référence Projet…':'Projet lié non accessible'}</option>}{data?.projects.map(project=><option key={project.id} value={project.id}>{project.code} · {project.name}</option>)}</select></label>
  <label className="text-sm">Décision<select aria-label="Décision du tutorat" className={hrSelectClassName+' w-full'} value={row.decision} disabled={disabled||!cap.canValidate} onChange={e=>change({decision:e.target.value as ResourceTutoring['decision']})}>{Object.entries(resourceTutoringDecisions).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  <label className="text-sm sm:col-span-2">Réserves / motif<textarea aria-label="Motif de décision du tutorat" maxLength={4000} className={hrInputClassName+' min-h-16 w-full'} value={row.decision_note} onChange={e=>change({decision_note:e.target.value})}/></label>
  <div className="min-w-0 space-y-2 sm:col-span-2"><p className="text-sm font-medium">Compétences canoniques liées</p><label className="block text-xs">Rechercher une compétence<input type="search" value={search} onChange={e=>setSearch(e.target.value)} className={hrInputClassName+' ml-2 max-w-sm'} aria-label="Rechercher une compétence du tutorat"/></label>
   {error?<p role="alert" className="text-xs text-rose-700 dark:text-rose-300">Références indisponibles. Les liens existants sont conservés ; réessayez avant d’en ajouter.</p>:isPending?<p role="status" className="text-xs">Chargement du catalogue canonique…</p>:<div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">{visible.map(skill=><P6Button key={skill.id} variant="ghost" disabled={disabled||row.skill_ids.length>=50} onClick={()=>change({skill_ids:[...row.skill_ids,skill.id]})}>{skill.code} · {skill.name}</P6Button>)}</div>}
   <ul className="flex flex-wrap gap-2">{row.skill_ids.map(id=><li key={id} className="flex min-w-0 items-center gap-1 text-xs"><span>{skillNames.get(id)??(isPending?'Chargement du libellé…':'Référence non accessible')}</span><P6Button variant="ghost" disabled={disabled} aria-label={'Retirer la compétence '+(skillNames.get(id)??'liée')} onClick={()=>change({skill_ids:row.skill_ids.filter(item=>item!==id)})}>Retirer</P6Button></li>)}</ul>
  </div>
  <div className="flex flex-wrap items-center gap-2 text-xs sm:col-span-2"><P6SemanticBadge label={resourceTutoringDecisions[row.decision]}/>{row.validated_at&&<span>Décision serveur du {new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short'}).format(new Date(row.validated_at))}</span>}<span>Toute modification du contenu remet la décision à contrôler. La sauvegarde est celle du plan, avec audit serveur.</span></div>
 </fieldset>;
}
