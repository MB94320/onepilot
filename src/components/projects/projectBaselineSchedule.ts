type SnapshotTask = {
  id: string;
  code: string;
  wbs: string;
  name: string;
  startDate?: string | null;
  dueDate?: string | null;
  plannedHours?: number | null;
};

type SnapshotMilestone = {id: string; code: string; name: string; plannedDate: string | null; forecastDate: string | null; status: string};
type SnapshotDeliverable = {id: string; code: string; name: string; taskId: string | null; milestoneId: string | null; plannedDate: string | null; replannedDate: string | null; status: string; acceptanceCriteria: string | null};
type SnapshotDependency = {id: string; predecessor: string; successor: string; type: string; lagDays: number | null};

export type BaselineSchedule = {
  tasks?: SnapshotTask[];
  milestones?: SnapshotMilestone[];
  deliverables?: SnapshotDeliverable[];
  dependencies?: SnapshotDependency[];
};

function labelsOf(rows: readonly {id:string; code:string; name:string}[], format: (row: {id:string; code:string; name:string}) => string) {
  const labels = new Map<string, string>();
  for (const row of rows) {
    // An ambiguous snapshot identity cannot name the referenced object.
    labels.set(row.id, labels.has(row.id) ? '' : format(row));
  }
  return labels;
}

export function projectBaselineSchedule(snapshot: BaselineSchedule, copy: {notLinked:string; missingReference:string}) {
  const tasks = snapshot.tasks?.map(row => ({...row, code:row.wbs || row.code}));
  const format = (row: {code:string; name:string}) => [row.code,row.name].filter(Boolean).join(' · ');
  const tasksById = labelsOf(tasks ?? [], format);
  const milestonesById = labelsOf(snapshot.milestones ?? [], format);
  const reference = (references: Map<string,string>, id:string|null) => id
    ? references.get(id) || copy.missingReference : copy.notLinked;

  return {
    tasks,
    milestones: snapshot.milestones,
    dependencies: snapshot.dependencies?.map(row => ({
      ...row,
      predecessorLabel: reference(tasksById,row.predecessor),
      successorLabel: reference(tasksById,row.successor),
    })),
    deliverables: snapshot.deliverables?.map(row => ({
      ...row,
      taskLabel: reference(tasksById,row.taskId),
      milestoneLabel: reference(milestonesById,row.milestoneId),
    })),
  };
}
