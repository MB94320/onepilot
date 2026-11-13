import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {p6CurrencyOptions} from '../../src/lib/p6-ui/currencyOptions.ts';

test('currency registry uses the runtime CLDR list, not a local commercial allowlist',()=>{
  const options=p6CurrencyOptions('EUR');
  assert.deepEqual(options.map(option=>option.value),Intl.supportedValuesOf('currency'));
  assert.equal(new Set(options.map(option=>option.value)).size,options.length);
  assert.ok(options.find(option=>option.value==='EUR')?.label.includes('euro'));
});
test('an existing non-listed code remains visible and is never silently substituted',()=>{
  const options=p6CurrencyOptions('ZZZ');
  assert.equal(options[0].value,'ZZZ');
  assert.match(options[0].label,/à vérifier/);
  assert.ok(options.some(option=>option.value==='EUR'));
});
test('source contract: Commerce edits use the common searchable currency selector',()=>{
  const source=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
  assert.match(source,/module==='commerce'\?<P6CurrencySelect/);
  assert.match(readFileSync('src/components/p6/P6CurrencySelect.tsx','utf8'),/P6SearchableSelect/);
});
test('source contract: cancel and drawer close share one canonical confirmation engine',()=>{
  const golden=readFileSync('src/components/golden/GoldenPage.tsx','utf8');
  assert.match(golden,/export function useGoldenDiscardChanges/);
  assert.match(golden,/data-p6-discard-confirmation/);
  assert.doesNotMatch(golden,/window\.confirm/);
  assert.match(readFileSync('src/components/p6/useP6DirtyGuard.ts','utf8'),/useGoldenDiscardChanges/);
  assert.match(readFileSync('src/components/p6/P6BusinessForm.tsx','utf8'),/canDiscard\(\)\.then/);
});
