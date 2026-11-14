import type {
  ProjectMutationOperation,
  ProjectMutationScalar,
  ProjectMutationStatusMode,
  ProjectMutationTable,
} from "./projectMutationContract";
import type {TaskDependencyInput,TaskDependencyBaseline} from './taskDependencies';

type PlanningMutationVersion = Readonly<{
  organizationId: string;
  projectId: string;
  recordId: string;
  previousUpdatedAt: unknown;
  patch: Record<string, ProjectMutationScalar>;
}>;

export class UnconfirmedPlanningMutation extends Error {
  constructor(record: 'deliverable'|'milestone') {
    super(record==='deliverable'?'DELIVERABLE_UPDATE_UNCONFIRMED':'MILESTONE_UPDATE_UNCONFIRMED');
  }
}

export class UnconfirmedDeliverableMutation extends UnconfirmedPlanningMutation {
  constructor() {
    super('deliverable');
  }
}

function mutationVersion(value: unknown) {
  if (typeof value !== 'string') return null;
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return null;
  // Preserve PostgreSQL's microseconds after Date.parse truncates to milliseconds.
  const fraction = value.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/)?.[1] ?? '';
  return BigInt(instant) * BigInt(1000) + BigInt(fraction.padEnd(6,'0').slice(3,6));
}

export function isNewerPlanningVersion(updatedAt: unknown, previousUpdatedAt: unknown) {
  const current = mutationVersion(updatedAt);
  const previous = mutationVersion(previousUpdatedAt);
  return current !== null && previous !== null && current > previous;
}

export const isNewerDeliverableVersion=isNewerPlanningVersion;

export function planningMutationMatches(attempt: PlanningMutationVersion, row: Record<string, unknown> | null) {
  if (!row || row.id !== attempt.recordId || row.organization_id !== attempt.organizationId || row.project_id !== attempt.projectId
    || row.archived_at !== null || !Object.keys(attempt.patch).length) return false;
  return isNewerPlanningVersion(row.updated_at, attempt.previousUpdatedAt)
    && Object.entries(attempt.patch).every(([key, value]) => row[key] === value);
}

export const deliverableMutationMatches=planningMutationMatches;

export async function mutateProjectRecord(input: {
  orgId: string;
  projectId: string;
  recordId: string;
  table: ProjectMutationTable;
  operation: ProjectMutationOperation;
  patch?: Record<string, ProjectMutationScalar>;
  statusMode?: ProjectMutationStatusMode;
  dependencies?: TaskDependencyInput[];
  expectedDependencies?:TaskDependencyBaseline[];
  expectedUpdatedAt?:string;
}) {
  const verifyPlanning = input.operation==='modify'&&(input.table==='project_deliverables'||input.table==='project_milestones');
  const unconfirmed=()=>input.table==='project_deliverables'?new UnconfirmedDeliverableMutation():new UnconfirmedPlanningMutation('milestone');
  const response = await fetch(
    `/api/organizations/${encodeURIComponent(input.orgId)}/projects/${encodeURIComponent(input.projectId)}/mutations`,
    {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recordId: input.recordId,
        table: input.table,
        operation: input.operation,
        patch: input.patch,
        statusMode: input.statusMode ?? "preserve",
        dependencies: input.dependencies,
        expectedDependencies:input.expectedDependencies,
        expectedUpdatedAt:input.expectedUpdatedAt,
      }),
    },
  ).catch((cause: unknown) => {
    if (verifyPlanning) throw unconfirmed();
    throw cause;
  });
  const body = await response.json().catch(() => null) as { error?: string; ok?: unknown; operation?: unknown; recordId?: unknown } | null;
  if (verifyPlanning && (!response.ok && (response.status >= 500 || response.status === 408)
    || response.ok && (body?.ok !== true || body.operation !== input.operation || body.recordId !== input.recordId))) {
    throw unconfirmed();
  }
  if (!response.ok) {
    const messages: Record<string,string> = {
      WBS_VERSION_CONFLICT:'Cette tâche a changé depuis son ouverture. Rechargez-la avant de réappliquer vos modifications ; aucune sauvegarde partielle.',
      WBS_DEPENDENCY_CYCLE:'La dépendance créerait un cycle. Retirez le prédécesseur situé en aval puis réessayez.',
      WBS_DEPENDENCY_SOURCE_UNAVAILABLE:'Le réseau des dépendances est indisponible. Rechargez le planning avant de modifier les liens.',
      WBS_DEPENDENCY_CONFLICT:'Les prédécesseurs ont changé depuis leur lecture. Rechargez la tâche ; aucune modification n’a été enregistrée.',
      WBS_SAVE_DENIED:'La tâche ou son projet n’est pas accessible en écriture. Aucune modification n’a été enregistrée.',
      INVALID_WBS_PATCH:'Vérifiez les valeurs de la tâche. La sauvegarde complète a été annulée.',
      INVALID_MILESTONE_DATE:'Vérifiez les dates du jalon. Une date planifiée valide est requise.',
      PLANNING_DATE_OUTSIDE_PROJECT:'La date planifiée doit rester dans la période du projet.',
      INVALID_PROJECT_DEPENDENCIES:'Vérifiez les prédécesseurs et leurs paramètres. Aucun changement n’a été enregistré.',
      PROJECT_DEPENDENCY_SCOPE_MISMATCH:'Les prédécesseurs doivent être distincts, différents de la tâche et accessibles dans le même projet.',
      WBS_TRANSACTION_FAILED:'La sauvegarde de la tâche et de ses liens a été annulée intégralement. Vérifiez les paramètres avant de réessayer.',
      PROJECT_CLOSEOUT_NOT_AUTHORIZED:'Clôture refusée : une revue GO courante, les réserves canoniques levées et un RETEX validé sont requis. Consultez Exigences, Actions, Risques et NC.',
      APPROVED_PROJECT_SOURCE_IMMUTABLE:'La source commerciale approuvée est figée. Utilisez une révision gouvernée pour modifier cet engagement.',
      GRANT_DENIED:'Vous ne disposez pas du droit de modification sur ce projet.',
      DELIVERABLE_VERSION_REQUIRED:'Rechargez le livrable pour vérifier sa version avant de le modifier.',
      DELIVERABLE_VERSION_CONFLICT:'Le livrable a changé ou n’est plus accessible en modification. Fermez puis rouvrez la fiche avant de réappliquer vos changements.',
      DELIVERY_WORKFLOW_REQUIRED:'Utilisez Livrables · contrôles pour la validation interne, la transmission ou la décision client. Le formulaire général ne remplace pas ces décisions historisées.',
      AUDIT_WORKFLOW_REQUIRED:'Utilisez le questionnaire Audit pour modifier une réponse, sa preuve ou sa réévaluation. Le formulaire général ne remplace pas ce workflow historisé.',
      BUSINESS_REFERENCE_IMMUTABLE:'La référence déjà attribuée est immuable. Aucune référence historique n’a été renumérotée.',
      PLANNING_REFERENCE_SCOPE_MISMATCH:'La tâche et le jalon doivent être des objets accessibles, non archivés, du même projet.',
      INVALID_PLANNING_REFERENCE:'Sélectionnez une tâche WBS et, si nécessaire, un jalon dans les listes du projet.',
      INVALID_CLIENT_REFERENCE:'Sélectionnez un tiers Commerce existant dans le référentiel de l’organisation.',
      CLIENT_REFERENCE_SCOPE_MISMATCH:'Le client doit être un tiers actif et accessible de cette organisation. Aucune correspondance historique n’est créée automatiquement.',
    };
    const code=body?.error??'';
    if(code==='MILESTONE_VERSION_CONFLICT'||code==='MILESTONE_VERSION_REQUIRED')throw new Error(code);
    throw new Error(messages[code]??'Enregistrement refusé. Vérifiez les champs, les droits et l’état du projet ; aucune modification n’a été confirmée.');
  }
}
