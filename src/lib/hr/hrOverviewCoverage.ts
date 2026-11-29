type EmployeeProjection = {
  data: readonly {id: string}[] | null;
  count: number | null;
  error: unknown;
};

/** Both reads are under the current session and must describe the same visible population. */
export function hasCompleteHrOverview(overview: EmployeeProjection, directory: EmployeeProjection): boolean {
  if (overview.error || directory.error || !overview.data || !directory.data ||
      overview.count !== overview.data.length || directory.count !== directory.data.length ||
      overview.count !== directory.count) return false;
  const directoryIds = new Set(directory.data.map(row => row.id));
  const overviewIds = new Set(overview.data.map(row => row.id));
  return directoryIds.size === directory.count && overviewIds.size === overview.count &&
    [...overviewIds].every(id => directoryIds.has(id));
}

export type HrVisibleHeadcount = {total:number; active:number; probation:number; departures:number};

export function readHrVisibleHeadcount(value:unknown): HrVisibleHeadcount | null {
  if (!value || typeof value !== "object") return null;
  const {total,active,probation,departures} = value as Partial<HrVisibleHeadcount>;
  if (typeof total !== "number" || typeof active !== "number" || typeof probation !== "number" || typeof departures !== "number") return null;
  if (![total,active,probation,departures].every(value=>Number.isSafeInteger(value)&&value>=0) ||
      active>total || probation>total || departures>total) return null;
  return {total,active,probation,departures};
}
