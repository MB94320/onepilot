export const projectRecordKinds = ['KOM', 'RDL', 'RETEX', 'BASELINE'] as const;
export type ProjectRecordKind = typeof projectRecordKinds[number];
export const projectRecordOperations = ['CREATE_PROJECT_RECORD', 'REVISE_PROJECT_RECORD', 'SAVE_PROJECT_RECORD', 'VALIDATE_PROJECT_RECORD'] as const;
export type ProjectRecordOperation = typeof projectRecordOperations[number];
export const projectRecordFields = [
  ['title', 'Titre', true], ['objectives', 'Objectifs', true], ['scope', 'Périmètre', false],
  ['governance', 'Gouvernance', false], ['planning', 'Planning', false], ['milestones', 'Jalons', false],
  ['budget', 'Budget / cadre économique', false], ['resources', 'Ressources', false],
  ['skills', 'Compétences', false], ['capacity', 'Charge / capacité', false], ['risks', 'Risques', false],
  ['quality', 'Qualité', false], ['deliverables', 'Livrables', false], ['communication', 'Communication', false],
  ['decisions', 'Décisions et réserves', true], ['lessons', 'Enseignements / RETEX', false],
] as const;
export type ProjectRecordField = typeof projectRecordFields[number][0];
export type ObsRow = {employeeId: string; role: string; parentEmployeeId?: string};
export type RaciRow = {taskId: string; responsibleId: string; accountableId: string; consultedIds: string[]; informedIds: string[]};
export type ProjectRecordContent = Partial<Record<ProjectRecordField | 'date', string>> & {participants?: string[]; obs?: ObsRow[]; raci?: RaciRow[]; actionIds?: string[]};
export const projectRecordLabels: Record<ProjectRecordKind, string> = {KOM: 'KOM — réunion de lancement', RDL: 'RdL — revue de lancement', RETEX: 'RETEX — retour d’expérience', BASELINE: 'Baseline — référence projet versionnée'};
export const projectGovernanceErrors: Record<string, string> = {
  PROJECT_BASELINE_LAUNCH_REQUIRED: 'Une décision LAUNCH courante GO ou GO sous conditions est requise pour valider la baseline. Les conditions restent obligatoires et ne sont pas levées par cette validation.',
  GOVERNANCE_EXISTS_REVISE: 'Un compte rendu existe déjà. Créez une nouvelle version depuis ce document.',
  GOVERNANCE_STALE_REVISION: 'Ce compte rendu a changé. Rechargez-le avant de modifier.',
  GOVERNANCE_IMMUTABLE_REVISE: 'Cette version est validée. Créez une nouvelle version sans écraser la précédente.',
  GOVERNANCE_LINK_DENIED: 'Une ressource, une tâche ou une action ne relève pas du périmètre autorisé.',
  INVALID_GOVERNANCE_CONTENT: 'Vérifiez les champs, les références et la structure OBS/RACI.',
  GOVERNANCE_INCOMPLETE: 'Complétez le titre, la date, les objectifs, les participants et les décisions. Chaque ligne RACI renseignée doit avoir R et A ; le RETEX exige des enseignements.',
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateProjectRecordRequest(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('VALIDATION_ERROR');
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some(key => !['operation','targetId','requestId','payload','reason'].includes(key))
    || !projectRecordOperations.includes(body.operation as ProjectRecordOperation)
    || !uuid.test(String(body.targetId)) || !uuid.test(String(body.requestId))
    || typeof body.reason !== 'string' || !body.reason.trim() || body.reason.length > 2000
    || !body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) throw Error('VALIDATION_ERROR');
  const payload = body.payload as Record<string, unknown>;
  const operation = body.operation as ProjectRecordOperation;
  const allowed = operation === 'CREATE_PROJECT_RECORD' ? ['kind','content'] : operation === 'REVISE_PROJECT_RECORD' ? [] : operation === 'SAVE_PROJECT_RECORD' ? ['revision','content'] : ['revision'];
  if (Object.keys(payload).some(key => !allowed.includes(key))) throw Error('VALIDATION_ERROR');
  if (operation === 'CREATE_PROJECT_RECORD' && !projectRecordKinds.includes(payload.kind as ProjectRecordKind)) throw Error('VALIDATION_ERROR');
  if (['SAVE_PROJECT_RECORD','VALIDATE_PROJECT_RECORD'].includes(operation) && (!Number.isInteger(payload.revision) || Number(payload.revision) < 1)) throw Error('VALIDATION_ERROR');
  if (['CREATE_PROJECT_RECORD','SAVE_PROJECT_RECORD'].includes(operation) && (!payload.content || typeof payload.content !== 'object' || Array.isArray(payload.content))) throw Error('VALIDATION_ERROR');
  return {operation, targetId: body.targetId as string, requestId: body.requestId as string, reason: body.reason.trim(), payload};
}
export function projectRecordTargetMatches(projectId: string, command: ReturnType<typeof validateProjectRecordRequest>, versions: readonly {id: string}[]) {
  const targetId=command.targetId.toLowerCase();
  return command.operation === 'CREATE_PROJECT_RECORD' ? targetId === projectId.toLowerCase() : versions.some(version => version.id === targetId);
}

type ProjectRecordScope = {
 projectRecordsV1:true;
 currentSnapshot:{project:{id:string}};
 canWrite:boolean;
 canApprove:boolean;
 versions:{id:string;organization_id:string;project_id:string}[];
};

/** Capabilities are issued by the canonical detail RPC for a single project. */
export function hasProjectRecordScope(value:unknown,organizationId:string,projectId:string):value is ProjectRecordScope {
 const detail=value as Partial<ProjectRecordScope>|null;
 if(detail?.projectRecordsV1!==true||detail.currentSnapshot?.project?.id!==projectId||
    typeof detail.canWrite!=='boolean'||typeof detail.canApprove!=='boolean'||!Array.isArray(detail.versions))return false;
 const seen=new Set<string>();
 for(const version of detail.versions){
  if(!version||typeof version.id!=='string'||!uuid.test(version.id)||seen.has(version.id)||
     version.organization_id!==organizationId||version.project_id!==projectId)return false;
  seen.add(version.id);
 }
 return true;
}

export function canOperateProjectRecord(
 capabilities:Pick<ProjectRecordScope,'canWrite'|'canApprove'>,
 operation:ProjectRecordOperation,
) {
 return operation==='VALIDATE_PROJECT_RECORD'?capabilities.canApprove:capabilities.canWrite;
}

export type ProjectRecordVersionReference = Readonly<{
 id:string;document_id:string;kind:ProjectRecordKind;version:number;revision:number;
}>;
export const projectGovernanceVersionKey='governance_version';
type GovernedVersion = ProjectRecordVersionReference&{organization_id:string;project_id:string;status:string};

/** Resolve an addressable version exclusively inside the already-authorized project projection. */
export function projectGovernanceVersion<T extends GovernedVersion>(
 requested:readonly string[],versions:readonly T[],organizationId:string,projectId:string,
):T|null {
 if(requested.length!==1||!uuid.test(requested[0]))return null;
 const matches=versions.filter(version=>version.id.toLowerCase()===requested[0].toLowerCase());
 if(matches.length!==1)return null;
 const [version]=matches;
 return version.organization_id===organizationId&&version.project_id===projectId&&
  version.status==='VALIDATED'&&uuid.test(version.document_id)&&projectRecordKinds.includes(version.kind)?version:null;
}

export type ProjectRecordIntent = Readonly<{
 command:ReturnType<typeof validateProjectRecordRequest>;
 organizationId:string;actorId:string;projectId:string;kind:ProjectRecordKind;source:ProjectRecordVersionReference|null;
}>;

type ProjectRecordWriteResult =
 | {state:'received';id:string}
 | {state:'refused';message:string|null}
 | {state:'unconfirmed'};

export async function sendProjectRecordIntent(
 intent:ProjectRecordIntent,send:(command:ProjectRecordIntent['command'])=>Promise<Response>,
):Promise<ProjectRecordWriteResult>{
 const response=await send(intent.command).catch(()=>null);
 if(!response)return {state:'unconfirmed'};
 const body=await response.json().catch(()=>null) as {ok?:boolean;message?:unknown;result?:{id?:unknown}}|null;
 if(!response.ok){
  if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==429)
   return {state:'refused',message:typeof body?.message==='string'?body.message:null};
  return {state:'unconfirmed'};
 }
 const id=body?.result?.id;
 if(body?.ok!==true||typeof id!=='string'||!uuid.test(id))return {state:'unconfirmed'};
 const changesIdentity=intent.command.operation==='CREATE_PROJECT_RECORD'||intent.command.operation==='REVISE_PROJECT_RECORD';
 return (changesIdentity?id===intent.command.targetId:id!==intent.command.targetId)?{state:'unconfirmed'}:{state:'received',id};
}

type ReadVersion=ProjectRecordVersionReference&{organization_id:string;project_id:string;source_version_id:string|null;status:string;created_by:string;updated_by:string;validated_by:string|null};

/** Reopen only the governed version reported by the command, in the same project and publication state. */
export function findProjectRecordReceipt<T extends ReadVersion>(intent:ProjectRecordIntent,id:string,projectId:string,versions:readonly T[]){
 if(projectId!==intent.projectId)return null;
 const matches=versions.filter(version=>version.id===id);
 if(matches.length!==1)return null;
 const [version]=matches;
 if(version.organization_id!==intent.organizationId||version.project_id!==intent.projectId||version.kind!==intent.kind||
    !uuid.test(version.document_id)||!Number.isInteger(version.version)||!Number.isInteger(version.revision))return null;
 const {source,command}=intent;
 if(command.operation==='CREATE_PROJECT_RECORD')
  return version.created_by===intent.actorId&&version.source_version_id===null&&version.version===1&&version.revision===1&&version.status==='DRAFT'?version:null;
 if(!source||version.document_id!==source.document_id)return null;
 if(command.operation==='REVISE_PROJECT_RECORD')
  return version.created_by===intent.actorId&&version.source_version_id===source.id&&version.version>source.version&&version.revision===1&&version.status==='DRAFT'?version:null;
 const status=command.operation==='VALIDATE_PROJECT_RECORD'?'VALIDATED':'DRAFT';
 return version.id===source.id&&version.updated_by===intent.actorId&&version.version===source.version&&version.revision===source.revision+1&&
  version.status===status&&(status!=='VALIDATED'||version.validated_by===intent.actorId)?version:null;
}
