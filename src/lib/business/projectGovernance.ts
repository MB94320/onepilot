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
  return command.operation === 'CREATE_PROJECT_RECORD' ? command.targetId === projectId : versions.some(version => version.id === command.targetId);
}
