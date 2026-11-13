import assert from 'node:assert/strict';
import test from 'node:test';
import {measuredVariance} from '../../src/lib/projects/projectHealthProjection.ts';

test('a stored zero variance without a measured base remains unknown', () => {
  for (const base of [0, null, undefined, '', false]) assert.equal(measuredVariance(0, base, 0), null);
});
test('missing earned value or stored variance cannot establish performance', () => {
  assert.equal(measuredVariance(0, 100, null), null);
  assert.equal(measuredVariance(null, 100, 100), null);
  assert.equal(measuredVariance(0, 100, -1), null);
});
test('explicit zero earned value is distinct from missing data', () => {
  assert.equal(measuredVariance(-100, 100, 0), -100);
});
test('measured zero and adverse or favourable variance preserve the Finance value', () => {
  assert.equal(measuredVariance(0, 100, 100), 0);
  assert.equal(measuredVariance(-20, 120, 100), -20);
  assert.equal(measuredVariance('20', '100', '120'), 20);
});
