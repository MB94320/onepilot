import { hrAuditQuestions, type HrAuditQuestionId } from './hrAuditReference.ts';

export const hrAuditWeights = [1, 2, 3] as const;
export type HrAuditWeight = typeof hrAuditWeights[number];
export type HrAuditWeighting = Partial<Record<HrAuditQuestionId, HrAuditWeight>>;

const codes: ReadonlySet<string> = new Set(hrAuditQuestions.map(question => question.id));

export function isHrAuditWeighting(value: unknown): value is HrAuditWeighting {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.entries(value).every(([code, weight]) => codes.has(code) && (weight === 1 || weight === 2 || weight === 3));
}
