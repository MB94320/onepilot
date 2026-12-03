import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import {
  isProjectMutationOperation,
  isProjectMutationTable,
  lifecycleStatusFor,
  sanitizeProjectMutationPatch,
  type ProjectMutationStatusMode,
} from "@/lib/projects/projectMutationContract";
import { OrganizationAuthorizationError, ROLE_SIMULATION_COOKIE } from "@/lib/server/authorization/requireOrganizationAccess";
import { requireServerMutation } from "@/lib/server/authorization/requireServerMutation";
import { requireProjectEditAccess } from "@/lib/server/authorization/projectEditAccess";
import { PILOT_ROUTE_POLICIES } from "@/lib/server/authorization/pilotRoutes";
import { createClient } from "@/lib/supabase/server";
import {convertedProjectLockedFields} from "@/lib/projects/portfolioEditPatch";
import {isPlanningDeliverableCode,isPlanningMilestoneCode,parsePlanningRecord,planningDateOutsideProject,planningDeliverableReceipt,planningMilestoneReceipt} from "@/lib/projects/planningRecord";
import {introducesTaskDependencyCycle,validTaskDependencies,taskDependencyBaseline} from '@/lib/projects/taskDependencies';
import {sameOriginBusinessRequest} from "@/lib/business/requestSecurity";
import {readProjectPlanningCollection} from "@/lib/projects/projectCriticalPath";
import {isNewerDeliverableVersion,isNewerPlanningVersion} from "@/lib/projects/projectMutations";
import {parseProjectLifecycleIntent, projectLifecycleReceipt} from "@/lib/projects/projectStatusTransition";
import { planningArchiveRpcArguments, planningArchiveRpcOutcome, planningArchiveRpcTable } from "@/lib/projects/planningArchiveRpc";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Explicit table allowlist bridges generated Supabase types.
type DynamicQuery = any;

function responseError(code: string, status: number) {
  return NextResponse.json({ error: code }, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** Creation of existing planning objects only; approvals, acceptance and tenant fields cannot be injected. */
export async function POST(request:Request,{params}:{params:Promise<{orgId:string;id:string}>}){
 try{
  if(!sameOriginBusinessRequest(request))return responseError('ORIGIN_DENIED',403);
  if(Number(request.headers.get('content-length')??0)>30000)return responseError('INVALID_PLANNING_RECORD',400);
  const input=parsePlanningRecord(await request.json());const {orgId,id}=await params;
  const access=await requireProjectEditAccess(orgId,id);const db=await createClient();
  const allocateCode=!Object.hasOwn(input.patch,'code');
  const codePrefix=input.table==='project_milestones'?'J':'DEL';
  const project=await db.from('project_projects').select('id,start_date,end_date,archived_at').eq('id',id).eq('organization_id',access.organizationId).maybeSingle();
  if(project.error||!project.data||allocateCode&&project.data.archived_at!=null)return responseError('PROJECT_NOT_FOUND',404);
  if(planningDateOutsideProject(String(input.patch.planned_date),project.data))return responseError('PLANNING_DATE_OUTSIDE_PROJECT',400);
  if(input.patch.owner_employee_id){const owner=await db.from('hr_employees').select('id').eq('id',String(input.patch.owner_employee_id)).eq('organization_id',access.organizationId).eq('is_active',true).maybeSingle();if(owner.error||!owner.data)return responseError('PLANNING_OWNER_SCOPE_MISMATCH',400);}
  for(const [field,tableName] of [['task_id','project_tasks'],['milestone_id','project_milestones']] as const){if(input.patch[field]){const linked=await db.from(tableName).select('id').eq('id',String(input.patch[field])).eq('organization_id',access.organizationId).eq('project_id',id).is('archived_at',null).maybeSingle();if(linked.error||!linked.data)return responseError('PLANNING_REFERENCE_SCOPE_MISMATCH',400);}}
  const table=db.from(input.table as never) as DynamicQuery;
  const readExisting=()=>table.select('*').eq('id',input.recordId).eq('organization_id',access.organizationId).eq('project_id',id).maybeSingle();
  const success=(recordId:string,code?:string)=>NextResponse.json({ok:true,recordId,...(code?{code}:{})},{headers:{'Cache-Control':'private, no-store'}});
  const verifyReplay=(row:Record<string,unknown>)=>{
   if(allocateCode){
    const readReceipt=codePrefix==='J'?planningMilestoneReceipt:planningDeliverableReceipt;
    const stored=readReceipt(access.organizationId,id,input,row);
    return stored&&typeof stored.code==='string'?success(input.recordId,stored.code):responseError('PLANNING_IDEMPOTENCY_CONFLICT',409);
   }
   return Object.entries(input.patch).every(([key,value])=>row[key]===value)
    ?success(input.recordId):responseError('PLANNING_IDEMPOTENCY_CONFLICT',409);
  };
  const existing=await readExisting();
  if(existing.error)return responseError('PLANNING_LOOKUP_FAILED',503);
  if(existing.data)return verifyReplay(existing.data);
  let code: string|undefined;
  if(allocateCode){
   const year=new Date().getFullYear();
   const reserved=await db.rpc('next_project_code',{target_organization_id:access.organizationId,target_year:year,code_prefix:codePrefix});
   if(reserved.error?.message==='NUMBERING_LIMIT_REACHED')return responseError('NUMBERING_LIMIT_REACHED',409);
   const allocated=reserved.data;
   if(reserved.error||!(codePrefix==='J'?isPlanningMilestoneCode(allocated)&&allocated.startsWith(`J-${year}-`):isPlanningDeliverableCode(allocated,year)))
    return responseError('PLANNING_REFERENCE_UNAVAILABLE',503);
   code=allocated;
  }
  const result=await table.insert({...input.patch,...(code?{code}:{}),id:input.recordId,organization_id:access.organizationId,project_id:id,status:'planned'}).select(code?'id,code':'id').single();
  if(result.error?.code==='23505'){
   const retry=await readExisting();
   if(retry.error&&allocateCode)return responseError('PLANNING_LOOKUP_FAILED',503);
   if(!retry.error&&retry.data)return verifyReplay(retry.data);
   return responseError('PLANNING_IDEMPOTENCY_CONFLICT',409);
  }
  if(result.error){
   if(code&&(result.status===0||result.status===408||result.status>=500))return responseError('PLANNING_CREATE_UNCONFIRMED',503);
   return responseError('PLANNING_CREATE_DENIED',403);
  }
  if(code&&(result.data?.id!==input.recordId||result.data.code!==code))return responseError('PLANNING_CREATE_UNCONFIRMED',503);
  return success(result.data.id,code);
 }catch(error){if(error instanceof OrganizationAuthorizationError)return responseError(error.code,error.status);return responseError(error instanceof Error&&/^(INVALID_PLANNING_|ACCEPTANCE_CRITERIA_REQUIRED)/.test(error.message)?error.message:'PLANNING_CREATE_DENIED',400);}
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ orgId: string; id: string }> },
) {
  if(!sameOriginBusinessRequest(request))return responseError('ORIGIN_DENIED',403);
  const { orgId, id: projectId } = await params;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || !isProjectMutationTable(body.table) || !isProjectMutationOperation(body.operation)
    || typeof body.recordId !== "string" || !body.recordId.trim()) {
    return responseError("INVALID_PROJECT_MUTATION_REQUEST", 400);
  }
  if (body.table === 'project_projects' && body.operation === 'modify') {
    const hasRawStatus=body.patch && typeof body.patch==='object' && Object.hasOwn(body.patch,'status');
    if (hasRawStatus && body.transition===undefined) return responseError('INVALID_PROJECT_TRANSITION',400);
    if (body.transition!==undefined) {
      const intent=parseProjectLifecycleIntent(body.transition);
      if (!intent || body.recordId!==projectId) return responseError('INVALID_PROJECT_TRANSITION',400);
      if (Object.hasOwn(body,'patch')) return responseError('PROJECT_TRANSITION_MIXED_EDIT',409);
      if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return responseError('PROJECT_TRANSITION_DENIED',403);
      try {
        const access=await requireProjectEditAccess(orgId,projectId);
        const db=await createClient();
        const {data,error}=await db.rpc('p6_project_status_transition' as never,{
          p_tenant:access.organizationId,p_project:projectId,p_request:intent.requestId,p_expected:intent.from,p_status:intent.to,p_reason:intent.reason,
        } as never);
        if (error) {
          if (error.message === 'ACTIVE_PROJECT_QUOTA_EXCEEDED') return responseError(error.message,409);
          if (error.message === 'ACTIVE_PROJECT_QUOTA_UNAVAILABLE') return responseError(error.message,503);
          if (error.code==='42501') return responseError('PROJECT_TRANSITION_DENIED',403);
          const code=['INVALID_PROJECT_TRANSITION','PROJECT_TRANSITION_STALE','PROJECT_TRANSITION_REQUEST_CONFLICT',
            'PROJECT_LAUNCH_NOT_APPROVED','ORDER_REVIEW_REQUIRED','PROJECT_CLOSEOUT_NOT_AUTHORIZED','PROJECT_CLOSEOUT_GUARDS_UNAVAILABLE'].find(value=>error.message.includes(value));
          return responseError(code??'PROJECT_TRANSITION_UNCONFIRMED',code==='INVALID_PROJECT_TRANSITION'?400:code?409:503);
        }
        if (!projectLifecycleReceipt(data,projectId,intent)) return responseError('PROJECT_TRANSITION_UNCONFIRMED',503);
        return NextResponse.json({ok:true,transition:data},{headers:{'Cache-Control':'private, no-store'}});
      } catch (error) {
        if (error instanceof OrganizationAuthorizationError) return responseError(error.code,error.status);
        return responseError('PROJECT_TRANSITION_UNCONFIRMED',503);
      }
    }
  }
  // Responses carry revisions, evidence, reassessment authority and history.
  // The generic editor cannot execute that workflow or archive its history.
  if(body.table==='project_audit_responses')return responseError('AUDIT_WORKFLOW_REQUIRED',400);
  const archiveRpcTable = planningArchiveRpcTable(body.table, body.operation, new URL(request.url).hostname,
    process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN,
    process.env.P6ONE_PLANNING_ARCHIVE_RPC_REHEARSAL === '1');
  if (archiveRpcTable && (await cookies()).has(ROLE_SIMULATION_COOKIE)) return responseError('PLANNING_ARCHIVE_DENIED', 403);
  const statusMode: ProjectMutationStatusMode = body.statusMode === "management" ? "management" : "preserve";
  const patchResult = body.operation === "modify"
    ? sanitizeProjectMutationPatch(body.table, body.patch)
    : { ok: true as const, patch: {} };
  if (!patchResult.ok) return responseError(patchResult.code, 400);
  const editingDeliverable = body.table === 'project_deliverables' && body.operation === 'modify';
  const editingMilestone = body.table === 'project_milestones' && body.operation === 'modify';
  const editingVersionedPlanningRecord=editingDeliverable||editingMilestone;
  const planningVersion = editingVersionedPlanningRecord && typeof body.expectedUpdatedAt === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(body.expectedUpdatedAt)
    && Number.isFinite(Date.parse(body.expectedUpdatedAt)) ? body.expectedUpdatedAt : null;
  if (editingVersionedPlanningRecord && !planningVersion)
    return responseError(editingMilestone?'MILESTONE_VERSION_REQUIRED':'DELIVERABLE_VERSION_REQUIRED', 400);
  const dependencies = body.dependencies;
  if (dependencies !== undefined && (
    body.table !== "project_tasks" || body.operation !== "modify" || !validTaskDependencies(dependencies,body.recordId)
  )) return responseError("INVALID_PROJECT_DEPENDENCIES", 400);

  try {
    const access = body.operation === "modify" ? await requireProjectEditAccess(orgId,projectId) : await requireServerMutation({
      orgId,
      ...PILOT_ROUTE_POLICIES.projectDetail,
      operation: body.operation,
      authorizeMembershipRoles: false,
      ...(archiveRpcTable ? { allowPlatformSuperadmin: false } : {}),
      resource: { type: "project", id: projectId },
    });
    const supabase = await createClient();
    const table = body.table;
    const recordId = body.recordId.trim();
    if(patchResult.patch.owner_employee_id){const owner=await supabase.from('hr_employee_overview').select('id').eq('id',String(patchResult.patch.owner_employee_id)).eq('organization_id',access.organizationId).maybeSingle();if(owner.error||!owner.data)return responseError('OWNER_SCOPE_MISMATCH',400);}
    let lookup = (supabase.from(table as never) as DynamicQuery)
      .select(table === "project_projects" ? "id,code,client_id,client_organization_id,project_manager_employee_id,source_id,opportunity_id,opportunity_number,source_type,source_reference,ordered_budget,budget_amount" : table==="project_tasks"?"id,updated_at":"id")
      .eq("id", recordId)
      .eq("organization_id", access.organizationId);
    if (table !== "project_projects") lookup = lookup.eq("project_id", projectId);
    else lookup = lookup.eq("id", projectId);
    if (editingVersionedPlanningRecord) lookup = lookup.is('archived_at', null);
    const existing = await lookup.maybeSingle();
    if (existing.error) return responseError("PROJECT_MUTATION_LOOKUP_FAILED", 503);
    if (!existing.data) return responseError("PROJECT_MUTATION_RESOURCE_NOT_FOUND", 404);
    if (archiveRpcTable) {
      const args = planningArchiveRpcArguments(archiveRpcTable, access.organizationId, projectId, recordId);
      const result = await supabase.rpc('p6_archive_planning_records' as never, args as never);
      const outcome = planningArchiveRpcOutcome(result.data, result.error, args);
      if (!outcome.ok) return responseError(outcome.code, outcome.status);
      return NextResponse.json({ ok: true, operation: body.operation, recordId }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    if (table === 'project_milestones' && body.operation === 'modify' && typeof patchResult.patch.planned_date === 'string') {
      const project = await supabase.from('project_projects').select('id,start_date,end_date')
        .eq('id', projectId).eq('organization_id', access.organizationId).maybeSingle();
      if (project.error) return responseError('PROJECT_MUTATION_LOOKUP_FAILED', 503);
      if (!project.data) return responseError('PROJECT_NOT_FOUND', 404);
      if (planningDateOutsideProject(patchResult.patch.planned_date, project.data))
        return responseError('PLANNING_DATE_OUTSIDE_PROJECT', 400);
    }
    if (table === "project_deliverables") {
      for (const [field, referenceTable] of [["task_id", "project_tasks"], ["milestone_id", "project_milestones"]] as const) {
        const reference = patchResult.patch[field];
        if (typeof reference !== "string") continue;
        const linked = await supabase.from(referenceTable).select("id")
          .eq("id", reference).eq("organization_id", access.organizationId)
          .eq("project_id", projectId).is("archived_at", null).maybeSingle();
        if (linked.error || !linked.data) return responseError("PLANNING_REFERENCE_SCOPE_MISMATCH", 400);
      }
    }
    if (table === "project_projects" && existing.data.source_type === "opportunity" && existing.data.opportunity_id &&
      convertedProjectLockedFields.some(field => Object.hasOwn(patchResult.patch,field) && patchResult.patch[field] !== existing.data[field])) {
      return responseError("APPROVED_PROJECT_SOURCE_IMMUTABLE",409);
    }
    if(table==='project_projects'){
      if (body.operation === 'modify' && Object.keys(patchResult.patch).length === 1
        && Object.hasOwn(patchResult.patch, 'project_manager_employee_id')) {
        if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return responseError('PROJECT_MANAGER_DENIED', 403);
        const manager = patchResult.patch.project_manager_employee_id;
        if (manager !== null && (typeof manager !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(manager))) {
          return responseError('PROJECT_MANAGER_SCOPE_MISMATCH', 400);
        }
        const employeeId = manager === null ? null : manager.toLowerCase();
        const { data, error } = await supabase.rpc('p6_assign_project_manager' as never, {
          p_tenant: access.organizationId,
          p_project: projectId,
          p_employee: employeeId,
          p_expected: existing.data.project_manager_employee_id,
        } as never);
        if (error?.code === '42501') return responseError('PROJECT_MANAGER_DENIED', 403);
        if (error?.message === 'PROJECT_MANAGER_SCOPE_MISMATCH') return responseError(error.message, 400);
        if (error?.code === 'PT409') return responseError(error.message, 409);
        const receipt = data as { id?: unknown; employeeId?: unknown } | null;
        if (error || receipt?.id !== projectId || receipt.employeeId !== employeeId) {
          return responseError('PROJECT_MANAGER_UNCONFIRMED', 503);
        }
        return NextResponse.json({ ok: true, operation: body.operation, recordId }, {
          headers: { 'Cache-Control': 'private, no-store' },
        });
      }
      if(typeof patchResult.patch.client_organization_id==='string'){
        const client=await supabase.from('external_organizations').select('id').eq('id',patchResult.patch.client_organization_id).eq('organization_id',access.organizationId).eq('status','ACTIVE').maybeSingle();
        if(client.error||!client.data)return responseError('CLIENT_REFERENCE_SCOPE_MISMATCH',400);
      }
      if(typeof patchResult.patch.client_id==='string'){
        const client=await supabase.from('project_clients').select('id').eq('id',patchResult.patch.client_id).eq('organization_id',access.organizationId).maybeSingle();
        if(client.error||!client.data)return responseError('CLIENT_REFERENCE_SCOPE_MISMATCH',400);
      }
    }

    if(table==='project_tasks'&&body.operation==='modify'){
      let baseline=body.expectedDependencies;
      if(dependencies!==undefined){
        const links=await readProjectPlanningCollection((from,to)=>supabase.from('project_dependencies')
          .select('id,predecessor_task_id,successor_task_id,dependency_type,lag_days,is_critical',{count:'exact'})
          .eq('organization_id',access.organizationId).eq('project_id',projectId).order('id').range(from,to)).catch(()=>null);
        if(!links)return responseError('WBS_DEPENDENCY_SOURCE_UNAVAILABLE',503);
        if(introducesTaskDependencyCycle(recordId,dependencies,links))return responseError('WBS_DEPENDENCY_CYCLE',409);
        if(baseline===undefined)baseline=taskDependencyBaseline(links.filter(link=>link.successor_task_id===recordId));
      }
      const result=await supabase.rpc('p6_project_record_command' as never,{p_tenant:access.organizationId,p_operation:'wbs_task_save',p_request:crypto.randomUUID(),p_target:recordId,p_payload:{projectId,patch:patchResult.patch,expectedUpdatedAt:typeof body.expectedUpdatedAt==='string'?body.expectedUpdatedAt:existing.data.updated_at,...(dependencies!==undefined?{dependencies,expectedDependencies:baseline}:{})},p_reason:'Modification WBS et prédécesseurs'} as never);
      if(result.error){if(result.error.message.includes('WBS_DEPENDENCY_REMOVAL_DENIED'))return responseError('WBS_DEPENDENCY_REMOVAL_DENIED',403);const code=['WBS_VERSION_CONFLICT','WBS_DEPENDENCY_CONFLICT','WBS_DEPENDENCY_CYCLE','BUSINESS_REFERENCE_IMMUTABLE','WBS_SAVE_DENIED','INVALID_WBS_PATCH','INVALID_PROJECT_DEPENDENCIES','PROJECT_DEPENDENCY_SCOPE_MISMATCH','OWNER_SCOPE_MISMATCH'].find(code=>result.error.message.includes(code));return responseError(code??'WBS_TRANSACTION_FAILED',(code?.includes('CONFLICT')||code==='WBS_DEPENDENCY_CYCLE')?409:code==='WBS_SAVE_DENIED'?403:400);}
      return NextResponse.json({ok:true,operation:body.operation,recordId},{headers:{'Cache-Control':'private, no-store'}});
    }

    const now = new Date(planningVersion
      ? Math.max(Date.now(), Date.parse(planningVersion) + 1)
      : Date.now()).toISOString();
    const updatePatch: Record<string, unknown> = body.operation === "modify"
      ? { ...patchResult.patch, updated_at: now }
      : { archived_at: body.operation === "archive" ? now : null, updated_at: now };
    if (body.operation !== "modify") {
      const status = lifecycleStatusFor(table, body.operation, statusMode);
      if (status) updatePatch.status = status;
    }

    let mutation = (supabase.from(table as never) as DynamicQuery)
      .update(updatePatch)
      .eq("id", recordId)
      .eq("organization_id", access.organizationId);
    if (table !== "project_projects") mutation = mutation.eq("project_id", projectId);
    else mutation = mutation.eq("id", projectId);
    if (planningVersion) mutation = mutation.eq('updated_at', planningVersion).is('archived_at', null);
    const result = await mutation.select(planningVersion ? "id,updated_at" : "id").maybeSingle();
    if (planningVersion && !result.error) {
      if (result.data?.id !== recordId) return responseError(editingMilestone?'MILESTONE_VERSION_CONFLICT':'DELIVERABLE_VERSION_CONFLICT', 409);
      // The historical BEFORE UPDATE trigger can replace the requested timestamp.
      // The row may already have changed, so this response must not invite a second write.
      const isNewer=editingMilestone?isNewerPlanningVersion:isNewerDeliverableVersion;
      if (!isNewer(result.data.updated_at, planningVersion))
        return responseError(editingMilestone?'MILESTONE_UPDATE_UNCONFIRMED':'DELIVERABLE_UPDATE_UNCONFIRMED', 503);
    }
    if (result.error?.message === 'ACTIVE_PROJECT_QUOTA_EXCEEDED') return responseError(result.error.message,409);
    if (result.error?.message === 'ACTIVE_PROJECT_QUOTA_UNAVAILABLE') return responseError(result.error.message,503);
    if(result.error?.message?.includes('PROJECT_CLOSEOUT_NOT_AUTHORIZED'))return responseError('PROJECT_CLOSEOUT_NOT_AUTHORIZED',409);
    if (result.error || !result.data) return responseError("PROJECT_MUTATION_RLS_OR_DATABASE_DENIED", 403);
    return NextResponse.json(
      { ok: true, operation: body.operation, recordId },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof OrganizationAuthorizationError) return responseError(error.code, error.status);
    return responseError("AUTHORIZATION_BACKEND_ERROR", 503);
  }
}
