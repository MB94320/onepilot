const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nextStatuses = {draft: 'planned', planned: 'active', active: 'closed'} as const;
type OriginStatus = keyof typeof nextStatuses;
type TargetStatus = (typeof nextStatuses)[OriginStatus];

export type ProjectLifecycleIntent = {requestId: string; from: OriginStatus; to: TargetStatus; reason: string};

export function nextProjectStatus(status: string): TargetStatus | null {
  return Object.hasOwn(nextStatuses, status) ? nextStatuses[status as OriginStatus] : null;
}

export function parseProjectLifecycleIntent(value: unknown): ProjectLifecycleIntent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const {requestId, from, to, reason, ...extra} = value as Record<string, unknown>;
  if (Object.keys(extra).length || typeof requestId !== 'string' || !uuid.test(requestId) ||
    typeof from !== 'string' || typeof to !== 'string' || nextProjectStatus(from) !== to ||
    typeof reason !== 'string' || !reason.trim() || reason.trim().length > 2000) return null;
  return {requestId, from: from as OriginStatus, to: to as TargetStatus, reason: reason.trim()};
}

export function projectLifecycleReceipt(result: unknown, projectId: string, intent: ProjectLifecycleIntent) {
  if (!result || typeof result !== 'object') return false;
  const {id, from, to} = result as Record<string, unknown>;
  return id === projectId && from === intent.from && to === intent.to;
}

const lifecycleMessages = {
  ACTIVE_PROJECT_QUOTA_EXCEEDED: ['Le plafond de projets actifs de l’offre est atteint. Terminez ou archivez un projet avant cette activation.', 'Your plan’s active project limit is reached. Complete or archive a project before activating this one.'],
  ACTIVE_PROJECT_QUOTA_UNAVAILABLE: ['Le plafond de projets actifs ne peut pas être vérifié. Aucune activation n’a été enregistrée.', 'The active project limit could not be verified. The project was not activated.'],
  INVALID_PROJECT_TRANSITION: ['Choisissez le prochain statut autorisé et renseignez le motif.', 'Choose the next allowed status and provide a reason.'],
  PROJECT_TRANSITION_MIXED_EDIT: ['Enregistrez séparément les autres modifications du projet et son changement de statut.', 'Save the other project changes separately from the status transition.'],
  PROJECT_TRANSITION_STALE: ['Le statut a changé. Rouvrez le projet avant de poursuivre.', 'The project status has changed. Reopen it before continuing.'],
  PROJECT_TRANSITION_REQUEST_CONFLICT: ['Cette décision a déjà été enregistrée sous un autre contenu. Rouvrez le projet.', 'This decision already exists with different details. Reopen the project.'],
  PROJECT_LAUNCH_NOT_APPROVED: ['La revue de lancement doit obtenir un GO.', 'The launch review requires a GO decision.'],
  ORDER_REVIEW_REQUIRED: ['La version de commande liée au projet doit disposer d’une revue ORDER approuvée et à jour.', 'The linked order version requires a current approved ORDER review.'],
  PROJECT_CLOSEOUT_GUARDS_UNAVAILABLE: ['Les protections de clôture sont indisponibles dans cet environnement.', 'The closeout safeguards are unavailable in this environment.'],
  PROJECT_CLOSEOUT_NOT_AUTHORIZED: ['La clôture exige une revue GO à jour, les livrables acceptés et un RETEX validé, avec les réserves levées.', 'Closing requires a current GO review, accepted deliverables, a validated lessons-learned record and resolved blockers.'],
  PROJECT_TRANSITION_DENIED: ['Vous ne disposez pas des droits nécessaires sur ce projet.', 'You do not have the required access to this project.'],
  PROJECT_TRANSITION_UNCONFIRMED: ['La transition n’a pas pu être confirmée. Rouvrez le projet pour vérifier son statut.', 'The transition could not be confirmed. Reopen the project to check its status.'],
} as const;

export function projectLifecycleMessage(code: string, english: boolean) {
  const messages = Object.hasOwn(lifecycleMessages, code) ? lifecycleMessages[code as keyof typeof lifecycleMessages] : lifecycleMessages.PROJECT_TRANSITION_UNCONFIRMED;
  return messages[english ? 1 : 0];
}

export async function changeProjectLifecycle(orgId: string, projectId: string, intent: ProjectLifecycleIntent, english: boolean) {
  const response = await fetch(`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/mutations`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({table: 'project_projects', operation: 'modify', recordId: projectId, transition: intent}),
  }).catch(() => null);
  const body = await response?.json().catch(() => null) as {ok?: boolean; error?: string; transition?: unknown} | null;
  if (!response?.ok || body?.ok !== true || !projectLifecycleReceipt(body.transition, projectId, intent)) {
    const reportedCode = response?.status === 403 ? 'PROJECT_TRANSITION_DENIED' : body?.error;
    throw Error(projectLifecycleMessage(reportedCode ?? 'PROJECT_TRANSITION_UNCONFIRMED', english));
  }
}
