type Row = Record<string, unknown>;

export type DeliverableStaffing = {
  project: {id:string};
  canWrite: boolean;
  people: {id:string;name:string}[];
  tasks: {id:string;name:string;dueDate:string|null;responsibleId?:string|null}[];
};
type Milestone = {id:string;name:string};
type ReadFailure = 'recordUnavailable'|'projectDenied'|'projectUnavailable'|'milestonesUnavailable';

export class QualityDeliverableReadError extends Error {
  readonly reason: ReadFailure;
  constructor(reason: ReadFailure) {
    super(reason);
    this.reason=reason;
  }
}

type ReadOptions = {
  organizationId:string;
  projectId:string;
  recordId:string|null;
  readDeliverable:()=>PromiseLike<Row|null>;
  readStaffing:()=>Promise<Response>;
  readProjectReference?:()=>Promise<Response>;
  readMilestones:()=>PromiseLike<Milestone[]>;
};

/** Optional Project reads never replace a fresh, scoped read of the canonical deliverable. */
export async function readQualityDeliverableContext(options: ReadOptions) {
  const {organizationId,projectId,recordId,readDeliverable,readStaffing,readProjectReference,readMilestones}=options;
  const [recordRead,staffingRead]=await Promise.allSettled([
    recordId ? readDeliverable() : Promise.resolve(null),
    readStaffing(),
  ]);
  const record=recordRead.status==='fulfilled'?recordRead.value:null;
  if(recordId&&(!record||record.id!==recordId||record.organization_id!==organizationId||record.project_id!==projectId||record.archived_at!=null)) {
    throw new QualityDeliverableReadError('recordUnavailable');
  }
  if(staffingRead.status==='rejected')throw new QualityDeliverableReadError('projectUnavailable');
  const response=staffingRead.value;
  if([401,403,404].includes(response.status))throw new QualityDeliverableReadError('projectDenied');
  if(!response.ok) {
    const failure=await response.json().catch(()=>null) as {error?:unknown}|null;
    if(failure?.error==='AUTHORIZATION_BACKEND_ERROR')throw new QualityDeliverableReadError('projectUnavailable');
    if(record&&[400,503].includes(response.status)){
      if(failure?.error==='STAFFING_PROJECT_SOURCE_UNAVAILABLE'&&readProjectReference){
        const reference=await readProjectReference().catch(()=>null);
        if(reference&&[401,403,404].includes(reference.status))throw new QualityDeliverableReadError('projectDenied');
        const payload=reference?.ok?await reference.json().catch(()=>null) as {project?:{id?:unknown;organization_id?:unknown}}|null:null;
        if(payload?.project?.id===projectId&&payload.project.organization_id===organizationId)
          return {record,staffing:null,milestones:null,verifiedProject:{id:projectId}};
      }
      return {record,staffing:null,milestones:null};
    }
    throw new QualityDeliverableReadError('projectUnavailable');
  }

  const staffing=await response.json().catch(()=>null) as DeliverableStaffing|null;
  if(!staffing?.project?.id||typeof staffing.canWrite!=='boolean'||!Array.isArray(staffing.people)||!Array.isArray(staffing.tasks)) {
    throw new QualityDeliverableReadError('projectUnavailable');
  }
  if(staffing.project.id!==projectId)throw new QualityDeliverableReadError('projectDenied');

  let milestones: Milestone[];
  try { milestones=await readMilestones(); }
  catch {
    if(record)return {record,staffing,milestones:null};
    throw new QualityDeliverableReadError('milestonesUnavailable');
  }
  return {record,staffing,milestones};
}
