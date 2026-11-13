import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseP6DateInput,dateInputDraftText,type P6DateInputDraft} from '../../src/lib/p6-ui/dateInput.ts';
test('canonical date input preserves real ISO values and locale order',()=>{
 assert.equal(parseP6DateInput('08/10/2026','fr'),'2026-10-08');
 assert.equal(parseP6DateInput('2026/10/08','en'),'2026-10-08');
 assert.equal(parseP6DateInput('2026/10/08','es'),'2026-10-08');
 assert.equal(parseP6DateInput(''),'');
});
test('invalid or ambiguous calendar dates are never emitted',()=>{
 for(const value of ['31/02/2026','29/02/2025','08/10/26','2026-10-08','2026/10/08'])assert.equal(parseP6DateInput(value,'fr'),null);
 assert.equal(parseP6DateInput('29/02/2024'),'2024-02-29');
});

test('invalid date draft cannot outlive an external value, locale or explicit reset cycle',()=>{
 const invalid:P6DateInputDraft={text:'31/02/2026',sourceValue:'2026-10-25',locale:'fr',resetKey:0};
 assert.equal(dateInputDraftText(invalid,'2026-10-25'),'31/02/2026');
 assert.equal(dateInputDraftText(invalid,''),null);
 assert.equal(dateInputDraftText(invalid,'2026-10-25','fr',1),null);
 assert.equal(dateInputDraftText(invalid,'2026-10-25','en',0),null);
 const emptyBase={...invalid,sourceValue:''};
 assert.equal(dateInputDraftText(emptyBase,'','fr',0),'31/02/2026');
 assert.equal(dateInputDraftText(emptyBase,'','fr',1),null);
});
test('empty draft is a real editing value, distinct from no draft',()=>{
 const draft:P6DateInputDraft={text:'',sourceValue:'',locale:'fr',resetKey:'cycle-a'};
 assert.equal(dateInputDraftText(draft,'','fr','cycle-a'),'');
 assert.equal(dateInputDraftText(draft,'','fr','cycle-b'),null);
 assert.equal(dateInputDraftText(null,'2026-10-25'),null);
});
