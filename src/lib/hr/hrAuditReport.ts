import { auditAssessment, isAuditAnswer, type AuditAnswer } from '../projects/auditAssessment.ts';
import { type OnepilotPdfConfig } from '../projects/onepilotPdf.ts';
import { formatP6Date, formatP6Percent, type P6Locale } from '../p6-ui/formatters.ts';
import { hrAuditQuestionEnglish } from './hrAuditReferenceEnglish.ts';
import { isHrAuditWeighting } from './hrAuditWeighting.ts';

export type HrAuditReportLanguage = 'fr' | 'en';
type Translate = (fr: string, en: string) => string;
type Header = {
  id: string;
  number: string;
  title: string;
  date: string;
  scope: string | null;
  template: {
    id: string;
    version: number;
    weighting?: { id: string; revision: number; referenceVersion: number; overrides: unknown };
    themes: { id: string; name: string; name_en: string }[];
    questions: {
      id: string; theme_id: string; code: string; question_text: string;
      conformity_criteria: string; evidence_examples: string; weight: number; critical?: boolean;
    }[];
  };
};
type Response = {
  questionId: string;
  answer: AuditAnswer;
  revision: number;
  score: number | null;
  finding: string | null;
  evidence: string | null;
  comment: string | null;
};
type Responses = {
  auditId: string;
  responses: Response[];
  assessment: {
    applicable: number;
    answered: number;
    nonApplicableCount: number;
    criticalQuestions: number;
    provisionalScore: number | null;
    total: number;
  };
};
type ReportCell = string | number | boolean | null;

const answers = {
  yes: ['Conforme', 'Compliant'],
  partial: ['Partiellement conforme', 'Partly compliant'],
  no: ['Non conforme', 'Noncompliant'],
  na: ['Non applicable', 'Not applicable'],
  pending: ['Non évalué', 'Not assessed'],
} as const;

export function projectHrAuditReport(audit: Header, state: Responses, auditId: string, language: HrAuditReportLanguage) {
  const t: Translate = (fr, en) => language === 'en' ? en : fr;
  const locale: P6Locale = language;
  const { template } = audit;
  const { responses, assessment } = state;
  const themeIds = new Set(template.themes.map(theme => theme.id));
  const questionIds = new Set(template.questions.map(question => question.id));
  const byQuestion = new Map(responses.map(response => [response.questionId, response]));
  const critical = template.questions.filter(question => question.critical
    && ['no', 'partial'].includes(byQuestion.get(question.id)?.answer ?? '')).length;
  const excluded = responses.filter(response => response.answer === 'na').length;
  if (audit.id !== auditId || state.auditId !== auditId || template.id !== 'P6ONE_HR_AUDIT'
    || template.version !== 1 || template.weighting && (template.weighting.id !== auditId
      || template.weighting.revision !== 1 || template.weighting.referenceVersion !== template.version
      || !isHrAuditWeighting(template.weighting.overrides)) || themeIds.size !== 8 || template.themes.length !== 8
    || questionIds.size !== 40 || template.questions.length !== 40
    || template.questions.some(question => !themeIds.has(question.theme_id))
    || responses.length !== byQuestion.size || responses.some(response => !questionIds.has(response.questionId)
      || !isAuditAnswer(response.answer))
    || assessment.total !== questionIds.size || assessment.answered !== responses.length
    || assessment.criticalQuestions !== critical || assessment.nonApplicableCount !== excluded || assessment.applicable !== questionIds.size - excluded
    || assessment.provisionalScore !== null && (!Number.isFinite(assessment.provisionalScore)
      || assessment.provisionalScore < 0 || assessment.provisionalScore > 100)) {
    throw new Error('HR_AUDIT_REPORT_SCOPE_MISMATCH');
  }

  const toPercent = (value: number | null) => formatP6Percent(value, { locale, precision: 1, fallback: t('Non évalué', 'Not assessed') });
  const title = t('Rapport d’audit RH', 'HR audit report');
  const qualification = t('Évaluation enregistrée', 'Recorded assessment');
  const scheduled = formatP6Date(audit.date, { locale });
  const evaluated = assessment.answered - assessment.nonApplicableCount;
  const coverage = assessment.applicable ? 100 * evaluated / assessment.applicable : null;
  const byTheme = new Map(template.themes.map(theme => [theme.id, language === 'en' ? theme.name_en : theme.name]));
  const themeMetrics = template.themes.map(theme => {
    const questions = template.questions.filter(question => question.theme_id === theme.id);
    const metrics = auditAssessment(questions, Object.fromEntries(questions.map(question => [
      question.id, { answer: byQuestion.get(question.id)?.answer },
    ])));
    const assessed = metrics.answered - metrics.nonApplicableCount;
    return {
      name: byTheme.get(theme.id)!,
      applicable: metrics.applicable,
      evaluated: assessed,
      coverage: metrics.applicable ? 100 * assessed / metrics.applicable : null,
      score: metrics.provisionalScore,
    };
  });

  const questions = template.questions.map(question => {
    const response = byQuestion.get(question.id);
    const answerLabels = answers[response?.answer ?? 'pending'];
    const translated = language === 'en' && Object.hasOwn(hrAuditQuestionEnglish, question.code)
      ? hrAuditQuestionEnglish[question.code as keyof typeof hrAuditQuestionEnglish] : undefined;
    const [label, expected, examples] = translated ?? [
      question.question_text, question.conformity_criteria, question.evidence_examples,
    ];
    return {
      code: question.code,
      theme: byTheme.get(question.theme_id)!,
      label, expected, examples,
      critical: Boolean(question.critical),
      answer: t(answerLabels[0], answerLabels[1]),
      score: response?.score ?? null,
      finding: response?.finding ?? null,
      evidence: response?.evidence ?? null,
      comment: response?.comment ?? null,
      revision: response?.revision ?? null,
    };
  });

  const summary: [string, ReportCell][] = [
    [t('Référence', 'Reference'), audit.number],
    [t('Intitulé', 'Title'), audit.title],
    [t('Date prévue', 'Planned date'), scheduled],
    [t('Périmètre', 'Scope'), audit.scope],
    [t('Référentiel figé', 'Frozen reference'), `V${template.version}`],
    ...(template.weighting ? [[t('Configuration de pondération figée', 'Frozen weighting configuration'),
      audit.number + ' · W' + template.weighting.revision] as [string, ReportCell]] : []),
    [t('Conformité des questions évaluées (%)', 'Conformity of assessed questions (%)'), assessment.provisionalScore],
    [t('Couverture des questions applicables (%)', 'Coverage of applicable questions (%)'), coverage],
    [t('Questions applicables évaluées', 'Applicable questions assessed'), evaluated],
    [t('Questions applicables', 'Applicable questions'), assessment.applicable],
    [t('Questions non applicables', 'Not applicable questions'), assessment.nonApplicableCount],
    [t('Écarts critiques', 'Critical gaps'), critical],
  ];

  const pdf: OnepilotPdfConfig = {
    brand: 'p6one',
    language,
    compactTables: true,
    hideKpiHeading: true,
    title,
    subtitle: `${audit.number} · ${audit.title}`,
    context: `${qualification} · ${t('Référentiel figé', 'Frozen reference')} V${template.version}`,
    filters: {
      [t('Date prévue', 'Planned date')]: scheduled,
      [t('Périmètre', 'Scope')]: audit.scope ?? t('Non renseigné', 'Not specified'),
    },
    kpis: [
      { label: t('Conformité des questions évaluées', 'Conformity of assessed questions'), value: toPercent(assessment.provisionalScore) },
      { label: t('Couverture', 'Coverage'), value: assessment.applicable ? toPercent(coverage) : t('Non applicable', 'Not applicable') },
      { label: t('Questions applicables évaluées', 'Applicable questions assessed'), value: `${evaluated} / ${assessment.applicable}` },
      { label: t('Écarts critiques', 'Critical gaps'), value: critical },
    ],
    tables: [{
      title: t('Synthèse par thème', 'Summary by theme'),
      columns: [t('Thème', 'Theme'), t('Évaluées', 'Assessed'), t('Applicables', 'Applicable'), t('Couverture', 'Coverage'), t('Conformité', 'Conformity')],
      columnWeights: [4, 1, 1, 1.4, 1.4],
      rows: themeMetrics.map(theme => [
        theme.name, theme.evaluated, theme.applicable, theme.applicable ? toPercent(theme.coverage) : t('Non applicable', 'Not applicable'),
        toPercent(theme.score),
      ]),
    }],
  };

  const columns = [
    { label: t('Référence', 'Reference'), value: (row: typeof questions[number]) => row.code },
    { label: t('Thème', 'Theme'), value: (row: typeof questions[number]) => row.theme },
    { label: t('Question', 'Question'), value: (row: typeof questions[number]) => row.label },
    { label: t('Attendus', 'Criteria'), value: (row: typeof questions[number]) => row.expected },
    { label: t('Exemples de preuves', 'Evidence examples'), value: (row: typeof questions[number]) => row.examples },
    { label: t('Critique', 'Critical'), value: (row: typeof questions[number]) => row.critical },
    { label: t('Réponse', 'Answer'), value: (row: typeof questions[number]) => row.answer },
    { label: t('Score (%)', 'Score (%)'), value: (row: typeof questions[number]) => row.score },
    { label: t('Constat', 'Finding'), value: (row: typeof questions[number]) => row.finding },
    { label: t('Référence de preuve', 'Evidence reference'), value: (row: typeof questions[number]) => row.evidence },
    { label: t('Commentaire ou justification', 'Comment or justification'), value: (row: typeof questions[number]) => row.comment },
    { label: t('Révision', 'Revision'), value: (row: typeof questions[number]) => row.revision },
  ];

  return {
    fileName: `p6one-audit-rh-${audit.number.replace(/[^A-Za-z0-9_-]/g, '-')}`,
    summary,
    questions,
    columns,
    pdf,
    summarySheet: t('Synthèse', 'Summary'),
    questionsSheet: t('Questions', 'Questions'),
  };
}

export type HrAuditReportInput = [Header, Responses];
