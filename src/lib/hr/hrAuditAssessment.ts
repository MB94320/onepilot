import {
  auditAssessment,
  auditThreshold,
  type AuditLinkedAction,
  type AuditLinkedNc,
  type AuditResponse,
} from '../projects/auditAssessment.ts';
import { hrAuditQuestions, hrAuditThemes, type HrAuditQuestionId } from './hrAuditReference.ts';

type HrAuditResponse = AuditResponse & { applicabilityJustification?: string };
type HrAuditResponses = Readonly<Partial<Record<HrAuditQuestionId, HrAuditResponse>>>;
type HrAuditLinks = {
  actions?: readonly AuditLinkedAction[];
  nonconformities?: readonly AuditLinkedNc[];
  criticalQuestionIds?: readonly HrAuditQuestionId[];
};

function hrAuditMetrics(result: ReturnType<typeof auditAssessment>) {
  const evaluated = result.compliant + result.partial + result.nonCompliant;
  return {
    ...result,
    score: result.provisionalScore,
    scoreBand: auditThreshold(result.provisionalScore),
    evaluated,
    coverage: result.applicable > 0 ? 100 * evaluated / result.applicable : null,
  };
}

export function projectHrAuditAssessment(responses: HrAuditResponses, links: HrAuditLinks = {}) {
  const { actions = [], nonconformities = [], criticalQuestionIds = [] } = links;
  const critical = new Set(criticalQuestionIds);
  const questions = hrAuditQuestions.map(question => ({
    ...question,
    weight: 1,
    critical: critical.has(question.id),
  }));

  const answers: Record<string, AuditResponse> = {};
  const unjustifiedNonApplicable: HrAuditQuestionId[] = [];
  for (const { id } of questions) {
    const response = responses[id];
    if (!response) continue;
    if (response.answer === 'na' && !response.applicabilityJustification?.trim()) {
      unjustifiedNonApplicable.push(id);
      continue;
    }
    answers[id] = response;
  }

  // Audit-wide actions and findings count at the overall level only.
  const linkedActions = actions.filter(action => action.questionId || action.questionIds?.length);
  const linkedNonconformities = nonconformities.filter(nc => nc.questionId);
  return {
    metrics: hrAuditMetrics(auditAssessment(questions, answers, actions, nonconformities)),
    themes: hrAuditThemes.map(theme => {
      const items = questions.filter(question => question.themeId === theme.id);
      return {
        ...theme,
        questions: items,
        metrics: hrAuditMetrics(auditAssessment(items, answers, linkedActions, linkedNonconformities)),
      };
    }),
    unjustifiedNonApplicable,
  };
}
