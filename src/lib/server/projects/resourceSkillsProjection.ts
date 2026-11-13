import 'server-only';
import type {createClient} from '@/lib/supabase/server';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import type {ResourceSkillMatrixAssessment,ResourceSkillNeed,ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';
type Db=Awaited<ReturnType<typeof createClient>>;
type Link=ResourceSkillNeedLink&{id:string};
type Skill={id:string;name:string;family:string|null;category:string|null};
/** Only the selected project's requirements and assigned population. Private
 * evidence/comments, cost, contact data and unrelated assessments stay out. */
export async function readProjectResourceSkills(db:Db,tenantId:string,projectId:string,assignments:{employee_id:string;assignment_status:string}[],people:{id:string;name:string}[],needs:ResourceSkillNeed[]){
 const decision=await db.rpc('p6one_authorize' as never,{p_organization_id:tenantId,p_module_key:'resources',p_permission_key:'READ'} as never);
 if(decision.error||decision.data!==true)throw Error('RESOURCE_READ_DENIED');
 const links=needs.length?await resourcePagedCollection<Link>((from,to)=>db.from('project_staffing_need_skills').select('id,staffing_need_id,canonical_skill_id,required_level',{count:'exact'}).eq('organization_id',tenantId).in('staffing_need_id',needs.map(n=>n.id)).order('id').range(from,to),row=>row.id):[];
 const skillIds=[...new Set(links.flatMap(link=>link.canonical_skill_id?[link.canonical_skill_id]:[]))],personIds=[...new Set(assignments.filter(row=>['planned','confirmed','active'].includes(row.assignment_status)).map(row=>row.employee_id))];
 const [catalog,assessments,references]=await Promise.all([
  skillIds.length?resourcePagedCollection<Skill>((from,to)=>db.from('hr_skill_catalog').select('id,name,family,category',{count:'exact'}).eq('organization_id',tenantId).in('id',skillIds).order('id').range(from,to),row=>row.id):Promise.resolve([]),
  skillIds.length&&personIds.length?resourcePagedCollection<ResourceSkillMatrixAssessment>((from,to)=>db.from('hr_employee_skills').select('id,employee_id,canonical_skill_id,initial_level,current_level,target_level,validation_status,validated_at,validated_by_employee_id,valid_until,archived_at,status',{count:'exact'}).eq('organization_id',tenantId).in('employee_id',personIds).in('canonical_skill_id',skillIds).is('archived_at',null).order('id').range(from,to),row=>row.id!):Promise.resolve([]),
  personIds.length?resourcePagedCollection<{id:string;employee_number:string|null;job_id:string|null;job:{name:string}|{name:string}[]|null}>((from,to)=>db.from('hr_employees').select('id,employee_number,job_id,job:hr_jobs(name)',{count:'exact'}).eq('organization_id',tenantId).in('id',personIds).order('id').range(from,to),row=>row.id):Promise.resolve([])
 ]);
 return {catalog,assessments,people:people.filter(person=>personIds.includes(person.id)).map(person=>{const reference=references.find(row=>row.id===person.id);return {id:person.id,full_name:person.name,employee_number:reference?.employee_number??null,job_id:reference?.job_id??null,job_name:(Array.isArray(reference?.job)?reference.job.length===1?reference.job[0].name:null:reference?.job?.name)??null};}),needs:needs.filter(need=>need.project_id===projectId),links};
}
