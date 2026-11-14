import {projectPlanningTaskId} from '../../lib/projects/projectDetailNavigation.ts';

type ProjectTaskRow = {
  id?: unknown;
  organization_id?: unknown;
  project_id?: unknown;
  archived_at?: unknown;
  code?: unknown;
  wbs_code?: unknown;
  name?: unknown;
};

type ProjectDependencyRow = {
  id?: unknown;
  organization_id?: unknown;
  project_id?: unknown;
  predecessor_task_id?: unknown;
  successor_task_id?: unknown;
  dependency_type?: unknown;
  lag_days?: unknown;
  is_critical?: unknown;
};

export const projectDependencyFromKey = 'planningDependencyFrom';

export function readProjectDependencyFrom(params: Pick<URLSearchParams, 'getAll'>) {
  const values = params.getAll(projectDependencyFromKey);
  return values.length === 1 ? projectPlanningTaskId(values[0]) : null;
}

export function projectTaskDependencySelection(taskId: string, fromTaskId = '') {
  return {planningTask: taskId, [projectDependencyFromKey]: fromTaskId};
}

function label(task: ProjectTaskRow) {
  return [task.code || task.wbs_code, task.name]
    .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
    .join(' · ');
}

export function projectTaskDependencies(
  organizationId: string,
  projectId: string,
  taskId: string,
  tasks: readonly ProjectTaskRow[],
  dependencies: readonly ProjectDependencyRow[],
  fromTaskId: string | null,
) {
  const currentId = projectPlanningTaskId(taskId);
  const canonicalProjectId = projectPlanningTaskId(projectId);
  const visibleTasks = new Map<string, ProjectTaskRow | null>();
  if (canonicalProjectId && organizationId) {
    for (const task of tasks) {
      const id = projectPlanningTaskId(task.id);
      if (!id || task.organization_id !== organizationId ||
          projectPlanningTaskId(task.project_id) !== canonicalProjectId || task.archived_at) continue;
      visibleTasks.set(id, visibleTasks.has(id) ? null : task);
    }
  }
  const links = currentId && visibleTasks.get(currentId) ? dependencies.flatMap(row => {
    const id = projectPlanningTaskId(row.id);
    if (!id || row.organization_id !== organizationId ||
        projectPlanningTaskId(row.project_id) !== canonicalProjectId) return [];
    const predecessorId = projectPlanningTaskId(row.predecessor_task_id);
    const successorId = projectPlanningTaskId(row.successor_task_id);
    if (predecessorId === successorId || (predecessorId !== currentId && successorId !== currentId)) return [];
    const direction = successorId === currentId ? 'predecessor' as const : 'successor' as const;
    const relatedId = direction === 'predecessor' ? predecessorId : successorId;
    const relatedTask = relatedId ? visibleTasks.get(relatedId) : null;
    if (!relatedId || !relatedTask) return [];
    return [{
      id,
      taskId: relatedId,
      taskLabel: label(relatedTask),
      direction,
      type: typeof row.dependency_type === 'string' ? row.dependency_type : null,
      lagDays: typeof row.lag_days === 'number' && Number.isInteger(row.lag_days) ? row.lag_days : null,
      critical: row.is_critical === true,
    }];
  }) : [];

  return {
    predecessors: links.filter(link => link.direction === 'predecessor'),
    successors: links.filter(link => link.direction === 'successor'),
    returnTask: links.find(link => link.taskId === fromTaskId) ?? null,
  };
}

export type ProjectTaskDependencyData = ReturnType<typeof projectTaskDependencies>;
