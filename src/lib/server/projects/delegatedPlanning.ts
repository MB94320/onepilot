import "server-only";
import {cookies} from "next/headers";
import {createClient} from "@/lib/supabase/server";
import {readProjectPlanningCollection} from "@/lib/projects/projectCriticalPath";
import {ROLE_SIMULATION_COOKIE} from "@/lib/server/authorization/requireOrganizationAccess";

type ProjectIdentity={id:string;code:string;name:string};
function identity(value:unknown,projectId:string):ProjectIdentity|null {
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const item=value as Record<string,unknown>;
 if(item.id!==projectId||typeof item.code!=="string"||typeof item.name!=="string")return null;
 return {id:projectId,code:item.code,name:item.name};
}

export async function readDelegatedPlanning(reference:string,projectId:string){
 if((await cookies()).has(ROLE_SIMULATION_COOKIE))return {status:"denied"} as const;
 const db=await createClient();
 const tenants=db.from("organizations").select("id");
 const organization=await (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(reference)
  ?tenants.eq("id",reference):tenants.eq("slug",reference)).maybeSingle();
 if(organization.error)return {status:"unavailable"} as const;
 if(!organization.data)return {status:"denied"} as const;
 const tenantId=organization.data.id;
 const readIdentity=()=>db.rpc("p6_planning_read_context" as never,{p_tenant:tenantId,p_project:projectId} as never);
 const access=await readIdentity();
 if(access.error)return {status:"unavailable"} as const;
 if(!access.data)return {status:"denied"} as const;
 const project=identity(access.data,projectId);
 if(!project)return {status:"unavailable"} as const;
 try{
  const [tasks,dependencies]=await Promise.all([
   readProjectPlanningCollection((from,to)=>db.from("project_tasks")
    .select("id,organization_id,project_id,parent_task_id,code,name,description,task_type,status,priority,start_date,due_date,planned_hours,remaining_hours,archived_at,task_kind,wbs_code,sequence_order,baseline_start_date,baseline_end_date,actual_start_date,actual_end_date,progress_percent,physical_weight,actual_hours,total_float_days,is_critical,owner_name,deliverable_reference",{count:"exact"})
    .eq("organization_id",tenantId).eq("project_id",project.id).order("id").range(from,to)),
   readProjectPlanningCollection((from,to)=>db.from("project_dependencies")
    .select("id,organization_id,project_id,predecessor_task_id,successor_task_id,dependency_type,lag_days",{count:"exact"})
    .eq("organization_id",tenantId).eq("project_id",project.id).order("id").range(from,to)),
  ]);
  if([...tasks,...dependencies].some(row=>row.organization_id!==tenantId||row.project_id!==project.id))return {status:"unavailable"} as const;
  const confirmation=await readIdentity();
  if(confirmation.error)return {status:"unavailable"} as const;
  if(!confirmation.data)return {status:"denied"} as const;
  const confirmed=identity(confirmation.data,projectId);
  if(!confirmed)return {status:"unavailable"} as const;
  return {status:"ready",organizationId:tenantId,project:confirmed,dependencies,tasks:tasks.map(task=>({...task,project_code:confirmed.code,project_name:confirmed.name}))} as const;
 }catch{return {status:"unavailable"} as const;}
}
