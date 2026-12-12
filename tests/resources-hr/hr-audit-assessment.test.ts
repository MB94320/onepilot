import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { projectHrAuditAssessment } from '../../src/lib/hr/hrAuditAssessment.ts';
import { hrAuditQuestions, hrAuditTemplateId, hrAuditTemplateVersion, hrAuditThemes } from '../../src/lib/hr/hrAuditReference.ts';

test('Founder V11.2 controls retain forty references and five questions per theme', () => {
  assert.deepEqual(
    hrAuditQuestions.map(question => question.id),
    Array.from({ length: 40 }, (_, index) => `RH-A${String(index + 1).padStart(2, '0')}`),
  );
  assert.equal(hrAuditThemes.length, 8);
  for (const theme of hrAuditThemes) {
    const items = hrAuditQuestions.filter(question => question.themeId === theme.id);
    assert.equal(items.length, 5);
    assert.ok(items.every(question => question.criteria && question.evidenceExamples));
  }
});

test('coverage and average stay distinct and only justified NA excludes a question', () => {
  const { metrics, themes, unjustifiedNonApplicable } = projectHrAuditAssessment({
    'RH-A01': { answer: 'yes' },
    'RH-A02': { answer: 'partial' },
    'RH-A03': { answer: 'no' },
    'RH-A04': { answer: 'na', applicabilityJustification: 'High season excluded from the audit scope' },
    'RH-A05': { answer: 'na', applicabilityJustification: '    ' },
  });
  assert.equal(metrics.score, 50);
  assert.equal(metrics.coverage, 3 / 39 * 100);
  assert.equal(metrics.state, 'incomplete');
  assert.equal(themes[0].metrics.score, 50);
  assert.equal(themes[0].metrics.coverage, 75);
  assert.equal(themes[1].metrics.score, null);
  assert.deepEqual(unjustifiedNonApplicable, ['RH-A05']);
});

test('criticals and actions remain visible when the QMS score is conforming', () => {
  const { metrics, themes } = projectHrAuditAssessment({
    'RH-A01': { answer: 'yes' },
    'RH-A02': { answer: 'yes' },
    'RH-A03': { answer: 'yes' },
    'RH-A04': { answer: 'yes' },
    'RH-A05': { answer: 'no' },
  }, {
    criticalQuestionIds: ['RH-A05'],
    actions: [
      { id: 'late', status: 'open', questionId: 'RH-A05', overdue: true },
      { id: 'across-the-audit', status: 'open' },
    ],
  });
  assert.equal(metrics.scoreBand, 'conform');
  assert.deepEqual(metrics.blockers.criticalQuestions, ['RH-A05']);
  assert.equal(metrics.openActions, 2);
  assert.equal(themes[0].metrics.overdueActions, 1);
  assert.equal(themes[0].metrics.openActions, 1);
  assert.equal(themes[1].metrics.openActions, 0);
});

test('a total absence of assessment remains distinct from an evaluated zero', () => {
  const pending = projectHrAuditAssessment({});
  const failed = projectHrAuditAssessment({ 'RH-A01': { answer: 'no' } });
  assert.equal(pending.metrics.score, null);
  assert.equal(pending.metrics.coverage, 0);
  assert.equal(pending.metrics.scoreBand, 'not_assessed');
  assert.equal(failed.metrics.score, 0);
  assert.equal(failed.metrics.scoreBand, 'nonconform');
});

test('private SQL catalog preserves the exact versioned application reference', () => {
  const script = readFileSync(new URL(
    '../../docs/p6one-v18/candidates/hr-audit-template-v1.sql',
    import.meta.url,
  ), 'utf8');
  const template = JSON.parse(script.split('$template_v1$')[1]);
  assert.equal(template.id, hrAuditTemplateId);
  assert.equal(template.version, hrAuditTemplateVersion);
  assert.deepEqual(template.themes, hrAuditThemes.map(({ id, label }, index) => ({
    code: id, name: label.fr, name_en: label.en, display_order: index + 1,
  })));
  assert.deepEqual(template.questions, hrAuditQuestions.map((question, index) => ({
    code: question.id,
    theme_code: question.themeId,
    question_order: index + 1,
    question_text: question.question,
    conformity_criteria: question.criteria,
    evidence_examples: question.evidenceExamples,
    weight: 1,
    mandatory: true,
  })));
});
