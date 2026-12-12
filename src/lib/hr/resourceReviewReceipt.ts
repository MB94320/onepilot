import {staffingNeedVersionAdvanced} from './staffingNeedReceipt.ts';

type Readback = Readonly<Record<string,unknown>>;
type Values = Readonly<{
 employee_id:string;review_year:number;status:string;objective_count:number;completed_objective_count:number;
 global_rating:number|null;review_details:Record<string,unknown>;
}>;

const object=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const normalized=(value:unknown):unknown=>{
 if(Array.isArray(value))return value.map(normalized);
 if(object(value))return Object.fromEntries(Object.keys(value).sort().map(key=>[key,normalized(value[key])]));
 return value;
};
const stamped=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value));

export function resourceReviewCanAdvance(status:string,cap:{canValidate?:boolean;canApprove?:boolean}){
 switch(status){
  case 'in_progress':return 'sent_to_manager';
  case 'sent_to_manager':return cap.canValidate?'manager_approved':null;
  case 'manager_approved':return cap.canApprove?'hr_provisional':null;
  case 'hr_provisional':return cap.canApprove?'completed':null;
  default:return null;
 }
}

export function resourceReviewReceiptMatches(
 identity:{organizationId:string;id:string;expectedVersion:string|null;previousStatus:string},
 values:Values,receipt:unknown,row:Readback|null,
){
 if(receipt!==identity.id||!row||row.id!==identity.id||row.organization_id!==identity.organizationId
  ||row.employee_id!==values.employee_id||row.review_year!==values.review_year||row.status!==values.status
  ||typeof row.updated_at!=='string'||!staffingNeedVersionAdvanced(identity.expectedVersion,row.updated_at)
  ||row.objective_count!==values.objective_count||row.completed_objective_count!==values.completed_objective_count
  ||row.global_rating!==values.global_rating||!object(row.review_details))return false;
 const expectedGoals=values.review_details.structured_goals;
 if(JSON.stringify(normalized(expectedGoals))!==JSON.stringify(normalized(row.review_details.structured_goals)))return false;
 if(values.status===identity.previousStatus)return true;
 switch(values.status){
  case 'sent_to_manager':return stamped(row.sent_to_manager_at);
  case 'manager_approved':return stamped(row.sent_to_manager_at)&&stamped(row.manager_validated_at);
  case 'hr_provisional':return stamped(row.manager_validated_at)&&stamped(row.hr_validated_at);
  case 'completed':return stamped(row.manager_validated_at)&&stamped(row.hr_validated_at)&&stamped(row.completed_at);
  case 'in_progress':return ['sent_to_manager_at','employee_validated_at','manager_validated_at','hr_validated_at','completed_at']
   .every(field=>row[field]===null);
  default:return false;
 }
}
