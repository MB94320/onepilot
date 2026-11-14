export type ObjectiveMeasurementDraft = {
  date: string;
  value: string;
  confidence: string;
  reference: string;
  comment: string;
};

type HistoricalMeasurement = {
  observed: number | null;
  confidence: number | null;
  comment: string | null;
};

const measuredText = (value: number | null) => value !== null && Number.isFinite(value) ? String(value) : '';

/** Historical entries are immutable. Starting a new reading may reuse measured
 * content, but its date and source provenance must be entered explicitly. */
export function objectiveMeasurementDraftFromHistory(row: HistoricalMeasurement): ObjectiveMeasurementDraft {
  return {
    date: '',
    value: measuredText(row.observed),
    confidence: measuredText(row.confidence),
    reference: '',
    comment: row.comment ?? '',
  };
}

export const emptyObjectiveMeasurementDraft = (): ObjectiveMeasurementDraft => ({
  date: '', value: '', confidence: '', reference: '', comment: '',
});
