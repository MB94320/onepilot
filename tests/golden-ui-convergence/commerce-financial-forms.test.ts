import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=(name:string)=>readFileSync(`src/components/p6/${name}.tsx`,'utf8');

test('costing and order adapt display formatting, not numerical business calculations',()=>{
  for(const name of ['P6CostingSheet','P6OrderSheet']){
    const text=source(name);
    assert.match(text,/formatP6Currency\(minor\/100,\{currency,precision:2\}\)/);
    assert.doesNotMatch(text,/new Intl\.|window\.confirm/);
  }
  assert.match(source('P6CostingSheet'),/totalCosting\(displayed,currency\)/);
  assert.match(source('P6OrderSheet'),/orderTotal\(displayed\)/);
  assert.match(source('P6CostingSheet'),/formatP6Percent\(totals\.grossMarginPercent/);
});
test('financial date fields share the localised date input and preserve ISO payload values',()=>{
  assert.match(source('P6OrderSheet'),/key==='dueDate'\?<P6DateInput/);
  assert.match(source('P6CommercialTerms'),/<P6DateInput/);
  assert.match(source('P6CommercialTerms'),/formatP6Date\(value\.deliveryDate\)/);
  assert.doesNotMatch(source('P6OrderSheet')+source('P6CommercialTerms'),/type="date"/);
});
test('financial accordions and inputs use shared primitives rather than local render variants',()=>{
  for(const name of ['P6CostingSheet','P6MarginPolicyEditor']){
    assert.match(source(name),/<P6Accordion/);
    assert.doesNotMatch(source(name),/<details|border-slate-300 bg-white p-2/);
  }
  for(const name of ['P6GateReview','P6GateDecision'])assert.match(source(name),/goldenInputClassName/);
});
test('changing the order reference cannot clear its lines before confirmation',()=>{
  assert.match(source('P6OrderSheet'),/async function changeCosting\(id:string\)\{if\(lines.length&&!await confirmChange\(\)\)return;/);
  assert.match(source('P6OrderSheet'),/\{confirmation\}<\/P6Drawer>/);
  const golden=readFileSync('src/components/golden/GoldenPage.tsx','utf8');
  assert.match(golden,/querySelectorAll<HTMLFormElement>/);
  assert.match(golden,/forms\.some\(form=>form\.dataset\.p6FormDirty==="true"\)/);
});
