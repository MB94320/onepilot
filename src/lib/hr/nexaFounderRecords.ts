import {staffingCapacityPeriod} from '../projects/staffingCapacityTotals.ts';
import {resourceTimeExactMonth,resourceTimeScopeIncludes} from './resourceTimeProjects.ts';

const organizationId = 'd3600000-0000-4000-8002-000000000000';
const backend = 'https://rstazhtzkfftspusooqc.supabase.co';
export const nexaStaffingProject = '0678dde3-ffd2-4134-b06c-e4d64391151d';
export const nexaTimeProject = '7fdf2ecd-818e-498c-89c1-123f42bbd7da';

type Resource = {id:string; employee_number:string; first_name:string; last_name:string; assignment_id:string};
type Skill = {id:string; employee_id:string; canonical_skill_id:string; current_level:number; validation_status:'declared'; required_level:number};
type ApprovedTime = {id:string; project_id:string; activity_date:string; hours:number; currency:string|null; cost:number|null};
type Records = {resource:Resource; skill:Skill; 'approved-time':ApprovedTime};
export type NexaFounderSection = keyof Records;
type Rpc = (name:string,args:{p_organization_id:string;p_project_id:string;p_section:NexaFounderSection})=>PromiseLike<{data:unknown;error:{code?:string}|null}>;

export function nexaFounderScope(tenantId:string|undefined, founder:boolean) {
  return founder && tenantId===organizationId && process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/,'')===backend;
}

const uuid = (value:unknown):value is string => typeof value==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const shortText = (value:unknown):value is string => typeof value==='string' && value.trim().length>0 && value.length<=200;
const level = (value:unknown) => typeof value==='number' && Number.isInteger(value) && value>=0 && value<=4;
const amount = (value:unknown) => typeof value==='number' && Number.isFinite(value) && value>=0;
const hasFields = (record:Record<string,unknown>, fields:string[]) =>
  Object.keys(record).length===fields.length && fields.every(field=>Object.hasOwn(record,field));

export function readNexaFounderProjection<S extends NexaFounderSection>(payload:unknown, section:S):Records[S] {
  if(!payload||typeof payload!=='object'||Array.isArray(payload)) throw Error('NEXA_PROJECTION_UNAVAILABLE');
  const row=payload as Record<string,unknown>;
  const valid=section==='resource'
    ? hasFields(row,['id','employee_number','first_name','last_name','assignment_id']) && uuid(row.id) &&
      row.employee_number==='EMP-000001' && shortText(row.first_name) && shortText(row.last_name) && uuid(row.assignment_id)
    : section==='skill'
      ? hasFields(row,['id','employee_id','canonical_skill_id','current_level','validation_status','required_level']) &&
        uuid(row.id) && uuid(row.employee_id) && uuid(row.canonical_skill_id) && level(row.current_level) &&
        level(row.required_level) && row.validation_status==='declared'
      : hasFields(row,['id','project_id','activity_date','hours','currency','cost']) &&
        uuid(row.id) && row.project_id===nexaTimeProject && row.activity_date==='2026-11-25' && amount(row.hours) &&
        (row.currency===null||typeof row.currency==='string'&&/^[A-Z]{3}$/.test(row.currency)) &&
        (row.cost===null||(row.currency!==null&&amount(row.cost)));
  if(!valid) throw Error('NEXA_PROJECTION_UNAVAILABLE');
  return row as Records[S];
}

export async function readNexaFounderRecord<S extends NexaFounderSection>(rpc:Rpc,section:S) {
  const result=await rpc('p6one_demo_nexa_founder_record',{
    p_organization_id:organizationId,
    p_project_id:section==='approved-time'?nexaTimeProject:nexaStaffingProject,
    p_section:section,
  });
  if(result.error) throw Error(result.error.code==='42501'?'NEXA_PROJECTION_DENIED':'NEXA_PROJECTION_UNAVAILABLE');
  return result.data===null?null:readNexaFounderProjection(result.data,section);
}

export const nexaStaffingWeek={from:'2027-03-01',to:'2027-03-05'} as const;
export const nexaDemoEmployee='0196edd0-6c0e-47e2-9cb9-8ff494f9b806';

/** Keep exact case scope distinct from a successfully read empty period. */
export function readNexaCapacityScope(search:Pick<URLSearchParams,'getAll'>) {
 const [project,resource,absenceResource,from,to,absenceFrom,absenceTo]=
  ['projectId','charge_resource','resource','charge_from','charge_to','absence_from','absence_to'].map(key=>search.getAll(key));
 const start=from[0]??absenceFrom[0]??nexaStaffingWeek.from, end=to[0]??absenceTo[0]??nexaStaffingWeek.to;
 const conflictingDates=(from.length>0||to.length>0)&&(absenceFrom.length>0||absenceTo.length>0);
 const valid=[project,resource,absenceResource,from,to,absenceFrom,absenceTo].every(values=>values.length<=1)
  &&from.length===to.length&&absenceFrom.length===absenceTo.length&&!conflictingDates
  &&(!project.length||project[0]==='all'||project[0]===nexaStaffingProject)
  &&[...resource,...absenceResource].every(value=>value==='all'||value===nexaDemoEmployee)
  &&staffingCapacityPeriod(start,end);
 return {valid,from:start,to:end};
}

export function nexaApprovedTimeMatches(row:ApprovedTime,employee:Resource|null,filters:{
  period:string; resource:string; project:string; status:string; currency:string; valuation:string; coverage:string; search:string;
},now=new Date()){
 const {period,resource,project,status,currency,valuation,coverage,search}=filters;
 const validPeriod=['all','current_month','previous_month','current_year','last_12_months'].includes(period)||resourceTimeExactMonth(period)!==null;
 const complete=row.cost!==null&&row.currency!==null;
 const scope=[row.activity_date,'PRJ-2026-001',employee?.employee_number,employee?.first_name,employee?.last_name];
 return validPeriod&&(status==='all'||status==='approved')&&(project==='all'||project==='project:'+row.project_id)
  &&(currency==='all'||currency===row.currency)
  &&(valuation==='all'||valuation===(complete?'COMPLETE':'UNAVAILABLE'))
  &&(coverage==='all'||coverage===(complete?'complete':'incomplete'))
  &&resourceTimeScopeIncludes({resource,period},employee?.id,row.activity_date,now)
  &&scope.filter(Boolean).join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
}
