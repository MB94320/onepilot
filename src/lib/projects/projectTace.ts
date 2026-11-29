import { resourceTimeEntries, type CanonicalTimeActivity } from "../hr/resourceTime.ts";
import { resourceCapacity, resourcePeriodDates, type ResourcePerson, type ResourceSources } from "./resourceWorkloadEngine.ts";

type Capacity = { employeeId: string; date: string; netHours: number | null };
type Allocation = { employeeId: string; projectId: string; date: string; percent: number };
type Time = { id: string; employeeId: string; projectId: string; date: string; decision: string; productiveHours: number | null };
type Source<T> = { state: "complete"; rows: readonly T[] } | { state: "denied" | "unavailable" };

type ProjectTaceInput = {
  projectId: string;
  from: string;
  to: string;
  capacity: Source<Capacity>;
  allocations: Source<Allocation>;
  time: Source<Time>;
};

const unavailable = (reason: "denied" | "unavailable" | "invalid-period" | "incomplete-capacity" | "inconsistent-allocation" | "incomplete-time" | "no-approved-time" | "zero-capacity") =>
  ({ state: reason, rate: null, netCapacityHours: null, approvedProductiveHours: null }) as const;

const keyFor = ({ employeeId, date }: { employeeId: string; date: string }) => JSON.stringify([employeeId, date]);
const measured = (value: number | null, max: number): value is number =>
  value !== null && Number.isFinite(value) && value >= 0 && value <= max;

/** Project-period calculation over complete, organization-scoped sources.
 * Daily committed allocation percentages must be reconciled across the employee's projects
 * before this input can be marked complete. Staffing demand alone is insufficient. */
export function calculateProjectTace({ projectId, from, to, capacity, allocations, time }: ProjectTaceInput) {
  if (capacity.state !== "complete" || allocations.state !== "complete" || time.state !== "complete") {
    return unavailable([capacity, allocations, time].some(source => source.state === "denied") ? "denied" : "unavailable");
  }
  let dates: Set<string>;
  try { dates = new Set(resourcePeriodDates(from, to)); }
  catch { return unavailable("invalid-period"); }

  const projectKeys = new Set(allocations.rows
    .filter(row => row.projectId === projectId && dates.has(row.date)).map(keyFor));
  if (!projectKeys.size) return unavailable("incomplete-capacity");
  const projectDays = new Map<string, number>();
  const totalAllocations = new Map<string, number>();
  const allocationKeys = new Set<string>();
  for (const row of allocations.rows) {
    if (!projectKeys.has(keyFor(row))) continue;
    const key = keyFor(row);
    const allocation = JSON.stringify([key, row.projectId]);
    if (!measured(row.percent, 100) || allocationKeys.has(allocation)) return unavailable("inconsistent-allocation");
    allocationKeys.add(allocation);
    const total = (totalAllocations.get(key) ?? 0) + row.percent;
    if (total > 100 + 1e-9) return unavailable("inconsistent-allocation");
    totalAllocations.set(key, total);
    if (row.projectId === projectId) projectDays.set(key, row.percent);
  }


  const capacityByDay = new Map<string, number>();
  for (const row of capacity.rows) {
    const key = keyFor(row);
    if (!projectDays.has(key)) continue;
    if (capacityByDay.has(key) || !measured(row.netHours, 24)) return unavailable("incomplete-capacity");
    capacityByDay.set(key, row.netHours);
  }
  let netCapacityHours = 0;
  for (const [key, percent] of projectDays) {
    const hours = capacityByDay.get(key);
    if (hours === undefined) return unavailable("incomplete-capacity");
    netCapacityHours += hours * percent / 100;
  }
  if (netCapacityHours === 0) return unavailable("zero-capacity");

  const approvedIds = new Set<string>();
  let approvedProductiveHours = 0;
  for (const row of time.rows) {
    if (row.projectId !== projectId || !dates.has(row.date) || row.decision !== "approved") continue;
    const allocation = projectDays.get(keyFor(row));
    if (!row.id || approvedIds.has(row.id) || allocation === undefined || !measured(row.productiveHours, 24)
      || (allocation === 0 && row.productiveHours > 0)) {
      return unavailable("incomplete-time");
    }
    approvedIds.add(row.id);
    approvedProductiveHours += row.productiveHours;
  }
  if (!approvedIds.size) return unavailable("no-approved-time");

  return { state: "measured", rate: 100 * approvedProductiveHours / netCapacityHours, netCapacityHours, approvedProductiveHours } as const;
}

type CanonicalProductiveTime = CanonicalTimeActivity & {
  id: string;
  organization_id: string;
  production_hours: number | null;
};

/** Local contract for a complete, signed Time read. Validate attribution before
 * selecting productive hours and preserve an unproven approval as unavailable. */
export function projectTaceTimeSource(input: {
  organizationId: string;
  projectId: string;
  from: string;
  to: string;
  asOf: string;
  source: Source<CanonicalProductiveTime>;
}): Source<Time> {
  const { organizationId, projectId, from, to, asOf, source } = input;
  if (source.state !== "complete") return { state: source.state };
  if (source.rows.some(row => row.organization_id !== organizationId)) return { state: "denied" };

  const time: Time[] = [];
  for (const row of source.rows) {
    if (row.canonical_project_id !== projectId || row.archived_at || row.validation_manager_status !== "approved"
      || row.activity_date < from || row.activity_date > to || row.activity_date > asOf) continue;
    const approvedAt = row.manager_validated_at?.slice(0, 10);
    if (!approvedAt || !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(approvedAt)) return { state: "unavailable" };
    if (approvedAt > asOf) continue;
    const [entry] = resourceTimeEntries([row], asOf);
    if (!entry || !row.id || !measured(entry.hours, 24) || !measured(row.production_hours, entry.hours)) return { state: "unavailable" };
    time.push({ id: row.id, employeeId: entry.employee_id, projectId: entry.project_id, date: entry.entry_date,
      decision: "approved", productiveHours: row.production_hours });
  }
  return { state: "complete", rows: time };
}

type StaffingCapacityAssignment = {
  organization_id: string;
  employee_id: string;
  project_id: string;
  assignment_status: string;
  start_date: string;
  end_date: string;
  allocation_percent: number;
};

const committedAssignments = new Set(["confirmed", "active", "completed"]);

/** Only consume reads that establish visibility of all overlapping allocations for
 * the participants. A project-filtered read alone cannot prove the denominator. */
export function projectTaceCapacitySources(input: {
  organizationId: string;
  projectId: string;
  from: string;
  to: string;
  asOf: string;
  staffing: Source<StaffingCapacityAssignment>;
  resources: { state: "complete"; people: readonly ResourcePerson[]; facts: ResourceSources }
    | { state: "denied" | "unavailable" };
}): { capacity: Source<Capacity>; allocations: Source<Allocation> } {
  const { organizationId, projectId, from, to, asOf, staffing, resources } = input;
  function unavailableCapacity(state: "denied" | "unavailable") {
    return { capacity: { state }, allocations: { state } };
  }
  if (staffing.state !== "complete" || resources.state !== "complete") {
    const denied = staffing.state === "denied" || resources.state === "denied";
    return unavailableCapacity(denied ? "denied" : "unavailable");
  }
  if (staffing.rows.some(row => row.organization_id !== organizationId)) return unavailableCapacity("denied");
  if (resources.facts.absencesAvailable !== true) return unavailableCapacity("unavailable");
  const toDate = to < asOf ? to : asOf;
  let dates: string[];
  try {
    resourcePeriodDates(asOf, asOf);
    resourcePeriodDates(from, to);
    dates = resourcePeriodDates(from, toDate);
  } catch {
    return unavailableCapacity("unavailable");
  }
  const participants = new Set(staffing.rows.filter(row =>
    row.project_id === projectId && committedAssignments.has(row.assignment_status)
  ).map(row => row.employee_id));
  const allocations: Allocation[] = [];
  for (const row of staffing.rows) {
    if (!participants.has(row.employee_id) || !committedAssignments.has(row.assignment_status)) continue;
    if (!Number.isFinite(row.allocation_percent)) return unavailableCapacity("unavailable");
    try {
      resourcePeriodDates(row.start_date, row.end_date);
    } catch {
      return unavailableCapacity("unavailable");
    }
    for (const date of dates) {
      if (date >= row.start_date && date <= row.end_date) {
        allocations.push({ employeeId: row.employee_id, projectId: row.project_id, date, percent: row.allocation_percent * 100 });
      }
    }
  }
  const capacityByDay = new Map<string, Capacity>();
  for (const allocation of allocations) {
    if (allocation.projectId !== projectId || capacityByDay.has(keyFor(allocation))) continue;
    const { employeeId, date } = allocation;
    const people = resources.people.filter(person => person.id === employeeId);
    const netHours = people.length === 1 ? resourceCapacity(people[0], date, date, resources.facts).capacity : null;
    capacityByDay.set(keyFor(allocation), { employeeId, date, netHours });
  }
  return {
    capacity: { state: "complete", rows: [...capacityByDay.values()] },
    allocations: { state: "complete", rows: allocations },
  };
}
