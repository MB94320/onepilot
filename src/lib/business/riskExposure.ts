import { decimalString, readDecimal } from "./decimal.ts";
import { riskScore } from "./taxonomies.ts";

export const riskExposureFormula = {
  version: 1,
  scale: 16,
} as const;

type Assessment = Readonly<{
  probability: unknown;
  impact: unknown;
  financialImpact: unknown;
}>;

type RiskRecord = Readonly<{
  probability?: unknown;
  impact?: unknown;
  residual_probability?: unknown;
  residual_impact?: unknown;
  revenue_impact_amount?: unknown;
  cost_impact_amount?: unknown;
}>;

const zero = BigInt(0);

function amountInHundredths(value: unknown): bigint | null {
  const input = typeof value === "number" ? String(value) : value;
  const decimal = readDecimal(input);
  if (!decimal || decimal.coefficient < zero || decimal.scale > 2) return null;
  return decimal.coefficient * BigInt(10) ** BigInt(2 - decimal.scale);
}

function measureAssessment(assessment: Assessment) {
  const score = riskScore(assessment.probability, assessment.impact);
  const amount = amountInHundredths(assessment.financialImpact);
  // The 4×4 coefficient terminates at four decimal places. Add these to the
  // amount's two decimal places and convert only at the presentation boundary.
  const exposure = score === null || amount === null
    ? null
    : Number(decimalString(amount * BigInt(score) * BigInt(10_000) / BigInt(riskExposureFormula.scale), 6));

  return {
    score,
    coefficient: score === null ? null : score / riskExposureFormula.scale,
    exposure,
  };
}

export function measureRiskExposure(gross: Assessment, residual: Assessment) {
  return {
    formulaVersion: riskExposureFormula.version,
    gross: measureAssessment(gross),
    residual: measureAssessment(residual),
  };
}

export function measureRecordedRiskExposure(row: RiskRecord) {
  const revenue = amountInHundredths(row.revenue_impact_amount);
  const cost = amountInHundredths(row.cost_impact_amount);
  // Both fields default to zero in project_risks. A zero pair alone does not
  // establish a recorded financial assessment. Residual amounts have no field.
  const hasRecordedAmount = (revenue ?? zero) + (cost ?? zero) > zero;
  const recordedAmount = revenue !== null && cost !== null && hasRecordedAmount
    ? decimalString(revenue + cost, 2)
    : null;

  return {
    ...measureRiskExposure(
      { probability: row.probability, impact: row.impact, financialImpact: recordedAmount },
      { probability: row.residual_probability, impact: row.residual_impact, financialImpact: null },
    ),
    recordedAmounts: {
      revenue: hasRecordedAmount && revenue !== null ? Number(decimalString(revenue, 2)) : null,
      cost: hasRecordedAmount && cost !== null ? Number(decimalString(cost, 2)) : null,
    },
  };
}
