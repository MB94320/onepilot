import 'server-only';
import type {createClient} from '@/lib/supabase/server';
import {resourcePagedCollection} from '@/lib/hr/resourcePagedCollection';
import {nexaFounderScope,nexaStaffingProject,readNexaFounderRecord} from '@/lib/hr/nexaFounderRecords';
import type {ResourceSkillMatrixAssessment,ResourceSkillNeed,ResourceSkillNeedLink} from '@/lib/hr/resourceSkillMatrixPresentation';

type Db=Awaited<ReturnType<typeof createClient>>;
type Link=ResourceSkillNeedLink&{id:string};
type Skill={id:string;name:string;family:string|null;category:string|null};
type PersonReference={id:string;employee_number:string|null;job_id:string|null;job:{name:string}|{name:string}[]|null};

const idsPerBatch=80,maxBatches=128,maxRows=10_000;
const coverageUnavailable='RESOURCE_SKILLS_COVERAGE_UNAVAILABLE';

function idBatches(ids:readonly string[]){
 return Array.from({length:Math.ceil(ids.length/idsPerBatch)},(_,index)=>ids.slice(index*idsPerBatch,(index+1)*idsPerBatch));
}

async function readBatches<T extends {id?:string|null},B>(batches:readonly B[],read:(batch:B)=>Promise<T[]>){
 const rows:T[]=[],identities=new Set<string>();
 for(const batch of batches){
  for(const row of await read(batch)){
   if(!row.id||identities.has(row.id)||rows.length>=maxRows)throw Error(coverageUnavailable);
   identities.add(row.id);
   rows.push(row);
  }
 }
 return rows;
}

/** Only the selected project's requirements and assigned population. Private
 * evidence/comments, cost, contact data and unrelated assessments stay out. */
export async function readProjectResourceSkills(db:Db,tenantId:string,projectId:string,assignments:{employee_id:string;assignment_status:string}[],people:{id:string;name:string}[],needs:ResourceSkillNeed[],founder=false){
 const decision=await db.rpc('p6one_authorize' as never,{p_organization_id:tenantId,p_module_key:'resources',p_permission_key:'READ'} as never);
 if(decision.error||decision.data!==true)throw Error('RESOURCE_READ_DENIED');
 const scopedNeeds=needs.filter(need=>need.project_id===projectId&&!['cancelled','closed','archived'].includes(need.staffing_status));
 const needBatches=idBatches(scopedNeeds.map(need=>need.id));
 if(needBatches.length>maxBatches)throw Error(coverageUnavailable);
 const links=await readBatches(needBatches,ids=>resourcePagedCollection<Link>(
  (from,to)=>db.from('project_staffing_need_skills').select('id,staffing_need_id,canonical_skill_id,required_level',{count:'exact'})
   .eq('organization_id',tenantId).in('staffing_need_id',ids).order('id').range(from,to),row=>row.id,
 ));
 const skillBatches=idBatches([...new Set(links.flatMap(link=>link.canonical_skill_id?[link.canonical_skill_id]:[]))]);
 const personIds=new Set(assignments.filter(row=>['planned','confirmed','active'].includes(row.assignment_status)).map(row=>row.employee_id));
 const personBatches=idBatches([...personIds]),referenceBatchCount=needBatches.length+skillBatches.length+personBatches.length;
 if(referenceBatchCount>maxBatches)throw Error(coverageUnavailable);
 const [catalog,references]=await Promise.all([
  readBatches(skillBatches,ids=>resourcePagedCollection<Skill>(
   (from,to)=>db.from('hr_skill_catalog').select('id,name,family,category',{count:'exact'})
    .eq('organization_id',tenantId).in('id',ids).eq('is_active',true).is('archived_at',null).order('id').range(from,to),row=>row.id,
  )),
  readBatches(personBatches,ids=>resourcePagedCollection<PersonReference>(
   (from,to)=>db.from('hr_employees').select('id,employee_number,job_id,job:hr_jobs(name)',{count:'exact'})
    .eq('organization_id',tenantId).in('id',ids).order('id').range(from,to),row=>row.id,
  )),
 ]);
 const activeSkillBatches=idBatches(catalog.map(skill=>skill.id));
 if(referenceBatchCount+personBatches.length*activeSkillBatches.length>maxBatches)throw Error(coverageUnavailable);
 const assessmentBatches=personBatches.flatMap(employees=>activeSkillBatches.map(skills=>({employees,skills})));
 const assessments=await readBatches(assessmentBatches,async({employees,skills})=>{
  try{
   return await resourcePagedCollection<ResourceSkillMatrixAssessment>(
    (from,to)=>db.from('hr_employee_skills').select('id,employee_id,canonical_skill_id,initial_level,current_level,target_level,validation_status,validated_at,validated_by_employee_id,valid_until,archived_at,status',{count:'exact'})
     .eq('organization_id',tenantId).in('employee_id',employees).in('canonical_skill_id',skills).is('archived_at',null).order('id').range(from,to),row=>row.id!,
   );
  }catch(error){
   const cause=error instanceof Error?error.cause:null;
   if(!cause||typeof cause!=='object'||!('code' in cause)||cause.code!=='42703'||
    !('message' in cause)||typeof cause.message!=='string'||!/^column (?:hr_employee_skills\.)?(?:canonical_skill_id|valid_until) does not exist$/.test(cause.message))throw error;
   // Reuse an exact identifier shared by the active catalogue and the validated
   // project need. A legacy declaration never proves effective coverage.
   const rows=await resourcePagedCollection<ResourceSkillMatrixAssessment&{employee_id:string;skill_id:string|null}>(
    (from,to)=>db.from('hr_employee_skills').select('id,employee_id,skill_id,initial_level,current_level,target_level,validation_status,archived_at,status',{count:'exact'})
     .eq('organization_id',tenantId).eq('validation_status','declared').in('employee_id',employees).in('skill_id',skills)
     .is('archived_at',null).order('id').range(from,to),row=>row.id!,
   );
   return rows.map(({skill_id,...row})=>{
    if(!skill_id||!skills.includes(skill_id)||!employees.includes(row.employee_id)||row.validation_status!=='declared')throw Error(coverageUnavailable);
    return {...row,canonical_skill_id:skill_id};
   });
  }
 });
 if(nexaFounderScope(tenantId,founder)&&projectId===nexaStaffingProject){
  const read=await readNexaFounderRecord((name,args)=>db.rpc(name as never,args as never),'skill').catch(()=>null);
  if(read&&personIds.has(read.employee_id)&&catalog.some(skill=>skill.id===read.canonical_skill_id)
    &&links.some(link=>link.canonical_skill_id===read.canonical_skill_id&&link.required_level===read.required_level)
    &&!assessments.some(row=>row.employee_id===read.employee_id&&row.canonical_skill_id===read.canonical_skill_id)){
    const {required_level: _requiredLevel,...assessment}=read;
    assessments.push(assessment);
  }
 }
 const referenceById=new Map(references.map(row=>[row.id,row]));
 return {catalog,assessments,people:people.filter(person=>personIds.has(person.id)).map(person=>{
  const reference=referenceById.get(person.id);
  const job=reference?.job;
  return {id:person.id,full_name:person.name,employee_number:reference?.employee_number??null,job_id:reference?.job_id??null,job_name:(Array.isArray(job)?job.length===1?job[0].name:null:job?.name)??null};
 }),needs:scopedNeeds,links};
}
