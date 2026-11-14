import {dateDay} from "../business/calendar.ts";
import {p6MeasuredNumber} from "../p6-ui/formatters.ts";

type ObjectiveProgressInput = {
  baseline_value?: unknown;
  current_value?: unknown;
  target_value?: unknown;
  improvement_direction?: unknown;
};

export function pilotageObjectiveProgress(row: ObjectiveProgressInput): number | null {
  const baseline = p6MeasuredNumber(row.baseline_value);
  const current = p6MeasuredNumber(row.current_value);
  const target = p6MeasuredNumber(row.target_value);
  if (baseline === null || current === null || target === null) return null;

  const delta = target - baseline;
  if (delta === 0) {
    const reached = row.improvement_direction === "decrease" ? current <= target : current >= target;
    return reached ? 100 : 0;
  }
  return Math.max(0, Math.min(100, 100 * ((current - baseline) / delta)));
}

type ObjectiveMeasurement = {objective_id?: unknown; measured_on?: unknown; measured_value?: unknown; target_value?: unknown};

export function pilotageMonthlyObjectiveMeasurements(
  objectiveCodes: ReadonlyMap<string, string>,
  measurements: readonly ObjectiveMeasurement[],
  asOf = new Date().toISOString().slice(0, 10),
  year: string | null = null,
) {
  const asOfDay = dateDay(asOf);
  if (year !== null && !/^\d{4}$/.test(year)) throw new TypeError("Année métier invalide.");
  const months = new Map<string, Map<string, {day: number; value: number | null; target: number | null; ambiguous: boolean}>>();
  for (const measurement of measurements) {
    if (typeof measurement.objective_id !== "string" || typeof measurement.measured_on !== "string") continue;
    if (year && !measurement.measured_on.startsWith(year + "-")) continue;
    const code = objectiveCodes.get(measurement.objective_id);
    if (!code) continue;

    let day: number;
    try { day = dateDay(measurement.measured_on); } catch { continue; }
    if (day > asOfDay) continue;
    const key = measurement.measured_on.slice(0, 7);
    const values = months.get(key) ?? new Map();
    const previous = values.get(code);
    const value = p6MeasuredNumber(measurement.measured_value);
    const target = p6MeasuredNumber(measurement.target_value);
    if (!previous || day > previous.day) {
      values.set(code, {day, value, target, ambiguous: false});
    } else if (day === previous.day && !previous.ambiguous && (previous.value !== value || previous.target !== target)) {
      values.set(code, {day, value: null, target: null, ambiguous: true});
    }
    months.set(key, values);
  }

  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([key, values]) => ({
    key,
    values: Object.fromEntries([...values].map(([code, measurement]) => [code, measurement.value])),
    ambiguousCodes: [...values].flatMap(([code, measurement]) => measurement.ambiguous ? [code] : []).sort(),
  }));
}
