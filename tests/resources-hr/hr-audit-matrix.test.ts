import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hrAuditControlPurpose, hrAuditMatrixColumns, hrAuditWeightedPoints } from '../../src/lib/hr/hrAuditMatrixReference.ts';
import { hrAuditQuestions, hrAuditThemes } from '../../src/lib/hr/hrAuditReference.ts';
import { auditAssessment } from '../../src/lib/projects/auditAssessment.ts';
import { hrAuditArrowGeometry } from '../../src/lib/p6-ui/auditArrowGeometry.ts';

test('matrix keeps exact ordered columns and a bilingual purpose for each frozen control', () => {
  assert.deepEqual(hrAuditMatrixColumns.map(([fr]) => fr), [
    'Thème', 'Référence', 'Question', 'Signification / objectif du contrôle', 'Attendus de conformité',
    'Type de preuve attendue', 'Preuve objective constatée', 'Criticité', 'Pondération', 'Réponse',
    'Score pondéré', 'Constat', 'Écart / Non-conformité', 'Action corrective',
    'Responsable', 'Échéance', 'Efficacité', 'Statut',
  ]);
  assert.equal(hrAuditQuestions.length, 40);
  assert.equal(Object.keys(hrAuditControlPurpose).length, 40);
  for (const question of hrAuditQuestions) {
    assert.ok(hrAuditControlPurpose[question.id][0].length > 20);
    assert.ok(hrAuditControlPurpose[question.id][1].length > 20);
  }
  assert.ok(hrAuditThemes.every(theme => hrAuditQuestions.filter(q => q.themeId === theme.id).length === 5));
});

test('scores use weight and keep N/A and uncovered controls separate', () => {
  assert.deepEqual(['yes', 'partial', 'no', 'na', ''].map(value => hrAuditWeightedPoints(
    value as Parameters<typeof hrAuditWeightedPoints>[0], 3,
  )), [300, 150, 0, null, null]);
  const assessment = auditAssessment([{ id: 'a', weight: 3 }, { id: 'b', weight: 2 }, { id: 'c', weight: 1 }],
    { a: { answer: 'partial' }, b: { answer: 'na' } });
  assert.equal(assessment.state, 'incomplete');
  assert.equal(assessment.score, null);
  assert.equal(assessment.provisionalScore, 50);
  assert.equal(assessment.applicable, 2);
});

test('the eight RH segments follow canonical theme order with one arrow head', () => {
  const keys = hrAuditThemes.map(theme => theme.id);
  const segments = hrAuditArrowGeometry(keys);
  assert.deepEqual(segments.map(segment => segment.key), keys);
  assert.equal(segments.filter(segment => segment.points.includes('1465,250')).length, 1);
  assert.ok(segments.every(segment => segment.domain === 'hr'));
  assert.ok(segments.every((segment, i) => i === 0 || segment.x > segments[i - 1].x));
});
