import {dateDay} from '../business/calendar.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';

export const objectiveMeasurementHistoryLimit = 100;
export const objectiveMeasurementIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const objectiveMeasurementParameter = 'pilotage_measurement';
export const objectiveMeasurementRecordParameter = 'pilotage_measurement_action';

export function objectiveMeasurementRecordRequested(search:Pick<URLSearchParams,'getAll'>) {
  const values=search.getAll(objectiveMeasurementRecordParameter);
  return values.length===1&&values[0]==='record';
}

export function objectiveMeasurementSelection(search:Pick<URLSearchParams,'getAll'>) {
  const values=search.getAll(objectiveMeasurementParameter);
  return {
    requested:values.length>0,
    id:values.length===1&&objectiveMeasurementIdPattern.test(values[0])?values[0].toLowerCase():null,
  };
}

export const objectiveMeasurementSources = ['commerce', 'projects', 'resources', 'quality', 'finance', 'documents', 'pilotage'] as const;
type MeasurementSource = (typeof objectiveMeasurementSources)[number];

const measurementSourceAliases: Record<string, MeasurementSource> = {
  sales: 'commerce', commercial: 'commerce',
  project: 'projects', projets: 'projects',
  rh: 'resources', hr: 'resources', staffing: 'resources', skills: 'resources',
  qualite: 'quality', 'qualité': 'quality',
  ged: 'documents', document: 'documents', doc: 'documents',
};

function measurementSource(value: unknown): MeasurementSource | null {
  if (typeof value !== 'string') return null;
  const source = value.trim().toLowerCase();
  return objectiveMeasurementSources.find(key => key === source) ??
    (Object.hasOwn(measurementSourceAliases, source) ? measurementSourceAliases[source] : null);
}

type MeasurementRow = {
  id?: unknown;
  measured_on?: unknown;
  measured_value?: unknown;
  target_value?: unknown;
  confidence_percent?: unknown;
  source_module?: unknown;
  source_reference?: unknown;
  source_period?: unknown;
  source_unit?: unknown;
  management_comment?: unknown;
};

export type ObjectiveMeasurementHistoryRow = {
  id: string;
  date: string;
  observed: number | null;
  target: number | null;
  confidence: number | null;
  source: MeasurementSource | null;
  sourceReference: string | null;
  sourcePeriod: string | null;
  unit: string | null;
  comment: string | null;
};

export function objectiveMeasurementHistory(rows: readonly MeasurementRow[], total: number | null) {
  const items = rows.flatMap((row): ObjectiveMeasurementHistoryRow[] => {
    if (typeof row.id !== 'string' || !objectiveMeasurementIdPattern.test(row.id) || typeof row.measured_on !== 'string') return [];
    try { dateDay(row.measured_on); } catch { return []; }
    const confidence = p6MeasuredNumber(row.confidence_percent);
    return [{
      id: row.id,
      date: row.measured_on,
      observed: p6MeasuredNumber(row.measured_value),
      target: p6MeasuredNumber(row.target_value),
      confidence: confidence !== null && confidence >= 0 && confidence <= 100 ? confidence : null,
      source: measurementSource(row.source_module),
      sourceReference: typeof row.source_reference === 'string' && row.source_reference.trim() && row.source_reference.trim().length <= 200
        ? row.source_reference.trim() : null,
      sourcePeriod: typeof row.source_period === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(row.source_period) ? row.source_period : null,
      unit: typeof row.source_unit === 'string' && row.source_unit.trim() && row.source_unit.length <= 80 ? row.source_unit : null,
      comment: typeof row.management_comment === 'string' && row.management_comment.trim() ? row.management_comment : null,
    }];
  });
  return {
    items,
    total,
    complete: total === rows.length && items.length === rows.length,
  };
}

export type ObjectiveMeasurementHistory = ReturnType<typeof objectiveMeasurementHistory>;

/** An artifact may use the rendered rows only when a fresh exact read returns
 * the same complete projection. Object identity cannot prove this because each
 * no-store read creates a new result object. */
export function sameObjectiveMeasurementHistory(
  rendered: ObjectiveMeasurementHistory | undefined,
  fresh: ObjectiveMeasurementHistory | undefined,
) {
  if (!rendered?.complete || !fresh?.complete || rendered.total !== fresh.total || rendered.items.length !== fresh.items.length) return false;
  return rendered.items.every((row, index) => {
    const other = fresh.items[index];
    return Boolean(other)
      && row.id === other.id
      && row.date === other.date
      && row.observed === other.observed
      && row.target === other.target
      && row.confidence === other.confidence
      && row.source === other.source
      && row.sourceReference === other.sourceReference
      && row.sourcePeriod === other.sourcePeriod
      && row.unit === other.unit
      && row.comment === other.comment;
  });
}

export function objectiveMeasurementSourceRow(history:ObjectiveMeasurementHistory,id:string) {
  if(history.complete!==true||history.total!==1||!Array.isArray(history.items)||history.items.length!==1) return null;
  const row=history.items[0];
  return typeof row?.id==='string'&&row.id.toLowerCase()===id?row:null;
}
