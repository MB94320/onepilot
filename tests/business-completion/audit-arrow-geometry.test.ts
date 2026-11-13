import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditArrowGeometry, auditArrowReference, auditArrowViewBox } from '../../src/lib/p6-ui/auditArrowGeometry.ts';

test('one geometry contains four AVV and eighteen Delivery steps in one arrow silhouette', () => {
  const keys = ['AVV-OPP', 'AVV-REP', 'AVV-CTR', 'AVV-PRO', ...'ABCDEFGHIJKLMNOPQR'];
  const segments = auditArrowGeometry(keys);
  assert.deepEqual(segments.map(segment => segment.key), keys);
  assert.equal(segments.filter(segment => segment.domain === 'avv').length, 4);
  assert.equal(segments.filter(segment => segment.domain === 'delivery').length, 18);
  assert.equal(new Set(segments.map(segment => segment.points)).size, 22);
  assert.equal(auditArrowViewBox, '0 0 1500 500');
  assert.deepEqual(auditArrowReference, JSON.parse(readFileSync(new URL('./fixtures/audit-arrow-reference.json', import.meta.url), 'utf8')));
  assert.match(auditArrowReference.find(segment => segment.key === 'R')!.points, /1465,250/);
  assert.deepEqual(auditArrowGeometry(keys), segments); // No display-mode input.
  assert.ok(segments.slice(0, 4).every(segment => segment.x < 355));
  assert.ok(segments.slice(4).every(segment => segment.x > 355));
});

test('historical snapshots do not acquire missing themes', () => {
  assert.deepEqual(auditArrowGeometry(['C', 'AVV-CTR', 'A']).map(segment => segment.key), ['AVV-CTR', 'C', 'A']);
  assert.deepEqual(auditArrowGeometry([]), []);
});
