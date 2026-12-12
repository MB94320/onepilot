import type {SupabaseClient} from '@supabase/supabase-js';
import type {Database} from '../supabase/database.types';
import {missingResourceRpc} from './resourceSourceCompatibility';

const staffingAssignmentReadRpc='p6one_hr_staffing_assignment_read';

type AssignmentScope={
 organizationId:string;
 projectId?:string;
 employeeId?:string;
 needId?:string;
 assignmentId?:string;
 period?:{from:string;to:string};
};

export async function readStaffingAssignmentPage<T>(
 db:SupabaseClient<Database>,scope:AssignmentScope,from:number,to:number,
 legacy:()=>PromiseLike<{data:T[]|null;count:number|null;error:unknown}>,
 newestFirst=false,
){
 let query=db.rpc(staffingAssignmentReadRpc as never,{
  p_organization_id:scope.organizationId,
  p_project_id:scope.projectId??null,
  p_employee_id:scope.employeeId??null,
  p_need_id:scope.needId??null,
  p_assignment_id:scope.assignmentId??null,
  p_from:scope.period?.from??null,
  p_to:scope.period?.to??null,
 } as never,{count:'exact'});
 if(newestFirst)query=query.order('start_date',{ascending:false});
 const result=await query.order('id').range(from,to).overrideTypes<T[],{merge:false}>();
 return missingResourceRpc(result.error,staffingAssignmentReadRpc)?legacy():result;
}
