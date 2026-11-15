import {deliveryControlPageSize,resolveProjectDeliveryControl} from './qualityDeliverableNavigation.ts';
import {projectPlanningTaskId} from './projectDetailNavigation.ts';

type Row = Record<string, unknown>;

export type DeliverableStaffing = {
  project: {id:string};
  canWrite: boolean;
  people: {id:string;name:string}[];
  tasks: {id:string;name:string;dueDate:string|null;responsibleId?:string|null}[];
};
type Milestone = {id:string;name:string;organization_id?:string;project_id?:string;archived_at?:string|null};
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
  readMilestones:(milestoneId?:string)=>PromiseLike<Milestone[]>;
};

type DeliveryControlRead={id:string;project_id:string;internalChecksComplete?:boolean;policyConfigured:boolean};
type DeliverableContext=Awaited<ReturnType<typeof readQualityDeliverableContext>>;

export function qualityDeliverableControlsAvailable(context:DeliverableContext|undefined,organizationId:string,projectId:string){
 const project=context?.staffing?.project??context?.verifiedProject;
 return Boolean(context?.record?.organization_id===organizationId&&context.record.project_id===projectId&&
  context.record.archived_at==null&&project?.id===projectId);
}

export function readQualityDeliveryControl(
 context:DeliverableContext|undefined,organizationId:string,projectId:string,payload:unknown,
):DeliveryControlRead|null{
 if(!qualityDeliverableControlsAvailable(context,organizationId,projectId)||!context?.record||
  !payload||typeof payload!=='object'||!('deliveries' in payload)||!Array.isArray(payload.deliveries))return null;
 const rows=payload.deliveries.filter(row=>typeof row==='object'&&row!==null&&!Array.isArray(row));
 const match=resolveProjectDeliveryControl({deliveryId:String(context.record.id),deliveryProjectId:projectId},rows);
 if(!match||typeof match.policyConfigured!=='boolean')return null;
 return {id:match.id,project_id:match.project_id,policyConfigured:match.policyConfigured,
  ...(typeof match.internalChecksComplete==='boolean'?{internalChecksComplete:match.internalChecksComplete}:{})};
}

const deliveryControlLookupPageLimit=20;

/** The read model bounds deliveries independently of its total for the project registry. */
export async function findQualityDeliveryControl(
 context:DeliverableContext|undefined,organizationId:string,projectId:string,readPage:(offset:number)=>Promise<unknown>,signal:AbortSignal,
){
 if(!qualityDeliverableControlsAvailable(context,organizationId,projectId))return null;
 const seen=new Set<string>();
 for(let page=0;page<deliveryControlLookupPageLimit;page++){
  signal.throwIfAborted();
  const offset=page*deliveryControlPageSize;
  const payload=await readPage(offset);
  signal.throwIfAborted();
  if(!payload||typeof payload!=='object'||!('offset' in payload)||payload.offset!==offset||
   !('deliveries' in payload)||!Array.isArray(payload.deliveries)||payload.deliveries.length>deliveryControlPageSize)throw Error('DELIVERY_CONTROLS_UNAVAILABLE');
  for(const row of payload.deliveries){
   const id=projectPlanningTaskId(row?.id);
   if(!id||!projectPlanningTaskId(row?.project_id)||seen.has(id))throw Error('DELIVERY_CONTROLS_UNAVAILABLE');
   seen.add(id);
  }
  const control=readQualityDeliveryControl(context,organizationId,projectId,payload);
  if(control)return {control,offset};
  if(payload.deliveries.some(row=>row.id===context?.record?.id))throw Error('DELIVERY_CONTROLS_UNAVAILABLE');
  if(payload.deliveries.length<deliveryControlPageSize)return null;
 }
 throw Error('DELIVERY_CONTROLS_INCOMPLETE');
}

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
        if(payload?.project?.id===projectId&&payload.project.organization_id===organizationId){
          const milestoneId=projectPlanningTaskId(record.milestone_id);
          let milestones:Milestone[]|null=null;
          if(milestoneId)try{
            const rows=await readMilestones(milestoneId);
            if(rows.length===0||(rows.length===1&&projectPlanningTaskId(rows[0].id)===milestoneId&&
              rows[0].organization_id===organizationId&&rows[0].project_id===projectId&&rows[0].archived_at==null))
              milestones=rows;
          }catch{/* Keep the verified deliverable and Project reference available. */}
          return {record,staffing:null,milestones,verifiedProject:{id:projectId}};
        }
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
