export type DelegatedTimeScope={
  organizationId:string;
  employeeId:string;
  projectId:string;
  day:string;
};

type WeekHours=Record<'avv'|'management'|'production'|'rework'|'training'|'intercontract'|'comments',string>;
type DelegatedTimeCommand={
  p_org:string;
  p_employee:string;
  p_project:string;
  p_day:string;
  p_command:string;
  p_hours:Record<string,number>;
  p_reason:string;
};
export type DelegatedTimeRpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{
  data:unknown;error:unknown;status:number;
}>;

export async function delegatedTimePreflight(
  rpc:DelegatedTimeRpc,organizationId:string,scope?:DelegatedTimeScope,
){
  if(scope&&scope.organizationId!==organizationId)return false;
  try {
    const result=await rpc('p6one_hr_delegated_time_preflight',{
      p_org:organizationId,p_employee:scope?.employeeId??null,p_project:scope?.projectId??null,p_day:scope?.day??null,
    });
    return !result.error&&result.data===true;
  }catch{return false;}
}

export function delegatedTimeCommand(scope:DelegatedTimeScope,line:WeekHours,commandId:string):DelegatedTimeCommand|null{
  const reason=line.comments.trim();
  const hours={
    avv_hours:Number(line.avv),management_hours:Number(line.management),production_hours:Number(line.production),
    rework_hours:Number(line.rework),training_hours:Number(line.training),intercontract_hours:Number(line.intercontract),
  };
  const values=Object.values(hours);
  const total=values.reduce((sum,value)=>sum+value,0);
  if(!reason||reason.length>2000||values.some(value=>!Number.isFinite(value)||value<0)||total<=0||total>24)return null;
  return {p_org:scope.organizationId,p_employee:scope.employeeId,p_project:scope.projectId,p_day:scope.day,p_command:commandId,p_hours:hours,p_reason:reason};
}

export async function saveDelegatedTimeCommand(rpc:DelegatedTimeRpc,command:DelegatedTimeCommand){
  try{
    const result=await rpc('p6one_hr_create_delegated_time_draft',command);
    if(!result.error&&result.data===command.p_command)return 'saved';
    if(result.error&&result.status>=400&&result.status<500&&result.status!==408)return 'rejected';
  }catch{/* Retry can reuse the same immutable command and UUID. */}
  return 'unconfirmed';
}
