import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {financeRegisterBadgeTone} from '../../src/lib/finance/registerStatus.ts';
import {financeValuationCopy} from '../../src/components/finance/financeValuationCopy.ts';

test('the same financial fact keeps its severity in both languages',()=> {
  assert.equal(financeValuationCopy.FR.status.critical, 'Critique');
  assert.equal(financeValuationCopy.EN.status.critical, 'Critical');
  for(const [code,tone] of [
    ['critical','danger'],['controlled','success'],['watch','warning'],['margin_unavailable','neutral'],
    ['overdue','danger'],['unknown_balance','neutral'],['collected','success'],['written_off','danger'],
    ['deficit','danger'],['balanced','success'],['rejected','danger'],['paid','success'],
    ['unrecognized_status','neutral'],['constructor','neutral'],
  ]) assert.equal(financeRegisterBadgeTone(code),tone);
});

test('Finance applies exact status semantics to both register modes and preserves the localized label',()=>{
  const page=readFileSync(new URL('../../src/components/finance/FinanceOperationsPage.tsx',import.meta.url),'utf8');
  assert.match(page, /<P6SemanticBadge tone=\{financeRegisterBadgeTone\(row\.displayStatusKey\)\}\s+semanticValue=\{row\.displayStatusKey\} label=\{row\.displayStatus\}/);
  assert.match(page, /render:column\.key==='status'\?registerStatus:undefined/);
  assert.match(page, /function renderRegisterCard[\s\S]*?\{registerStatus\(row\)\}/);
  assert.match(page,/displayStatus: status, displayStatusKey:statusKey/);
  assert.match(page,/displayStatus: keyedLabel\(expenseCopy\.editor\.statuses,row\.status\)\?\?row\.status, displayStatusKey:row\.status/);
  assert.doesNotMatch(page,/tone\(row\.displayStatus\)/);
});
