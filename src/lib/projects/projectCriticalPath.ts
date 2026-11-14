import type {PlanningDependency,PlanningTask} from '@/lib/business/projectPlanning';

type ScopedTask = PlanningTask & {project_id?: unknown};
type ScopedDependency = PlanningDependency & {project_id?: unknown};

/** Keep the PERT chart and its drawer on the same already-authorized project scope. */
export function projectCriticalPathScope<T extends ScopedTask,D extends ScopedDependency>(
 projectId: string, rows: readonly T[], dependencies: readonly D[],
) {
 const tasks=rows.filter(row=>row.project_id===projectId);
 const taskIds=new Set(tasks.map(row=>String(row.id)));
 const links=dependencies.filter(link=>
  link.project_id===projectId &&
  taskIds.has(String(link.predecessor_task_id??link.predecessor_id)) &&
  taskIds.has(String(link.successor_task_id??link.successor_id))
 );
 return {tasks,dependencies:links};
}
