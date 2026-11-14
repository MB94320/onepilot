import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {confirmOrderDraftReplacement,orderDraftHasReferenceData} from '../../src/lib/business/orderVersionDraft.ts';
import {formatP6Currency,formatP6Date} from '../../src/lib/p6-ui/formatters.ts';
import {parseP6DateInput} from '../../src/lib/p6-ui/dateInput.ts';
const source=(name:string)=>readFileSync(`src/components/p6/${name}.tsx`,'utf8');

test('costing and order adapt display formatting, not numerical business calculations',()=>{
  for(const name of ['P6CostingSheet','P6OrderSheet']){
    const text=source(name);
    assert.match(text,/formatP6Currency\(minor\/100,\{locale,currency,precision:2\}\)/);
    assert.match(text,/const locale=language==='EN'\?'en':'fr'|const locale=english\?'en':'fr'/);
    assert.doesNotMatch(text,/new Intl\.|window\.confirm/);
  }
  assert.match(source('P6CostingSheet'),/totalCosting\(displayed,currency\)/);
  assert.match(source('P6OrderSheet'),/orderTotal\(displayed\)/);
  assert.match(source('P6CostingSheet'),/formatP6Percent\(totals\.grossMarginPercent,\{locale,precision:2/);
  const fr=formatP6Currency(1234.50,{locale:'fr',currency:'EUR',precision:2});
  const en=formatP6Currency(1234.50,{locale:'en',currency:'EUR',precision:2});
  assert.match(fr,/1\s234,50/);
  assert.match(en,/1,234\.50/);
});
test('financial date fields share the localised date input and preserve ISO payload values',()=>{
  assert.match(source('P6OrderSheet'),/key==='dueDate'\?<P6DateInput [^>]*value=\{line\.dueDate\} onValueChange=\{value=>setLine\(\{\.\.\.line,dueDate:value\}\)\}/);
  assert.match(source('P6CommercialTerms'),/<P6DateInput/);
  assert.match(source('P6CommercialTerms'),/onValueChange=\{deliveryDate=>onChange\(\{\.\.\.value,deliveryDate\}\)\}/);
  assert.match(source('P6CommercialTerms'),/formatP6Date\(value\.deliveryDate,\{locale:english\?'en':'fr',fallback:copy\.missing\}\)/);
  assert.doesNotMatch(source('P6OrderSheet')+source('P6CommercialTerms'),/type="date"/);
  for(const [locale,displayed] of [['fr','19/03/2027'],['en','2027/03/19']] as const){
    const iso=parseP6DateInput(displayed,locale);
    assert.equal(iso,'2027-03-19');
    assert.equal(formatP6Date(iso,{locale}),displayed);
  }
});
test('financial accordions and inputs use shared primitives rather than local render variants',()=>{
  for(const name of ['P6CostingSheet','P6MarginPolicyEditor']){
    assert.match(source(name),/<P6Accordion/);
    assert.doesNotMatch(source(name),/<details|border-slate-300 bg-white p-2/);
  }
  for(const name of ['P6GateReview','P6GateDecision'])assert.match(source(name),/goldenInputClassName/);
});
test('changing reference or copying the quote cannot replace draft data before confirmation',async()=>{
  const order=source('P6OrderSheet');
  assert.match(order,/async function changeCosting\(id:string\)\{\s*if\(id===costingId\)return;\s*await confirmOrderDraftReplacement\(referenceReplacementPending,referenceDataEntered\(\),confirmChange,\(\)=>\{/);
  assert.match(order,/async function fromQuote\(\)\{[\s\S]*?await confirmOrderDraftReplacement\(referenceReplacementPending,referenceDataEntered\(\),confirmCopy,\(\)=>\{/);
  assert.match(order,/termsRef\.current\?\.querySelector\('\[aria-invalid="true"\]'\)/);
  assert.match(order,/P6CommercialTerms key=\{termsRevision\}/);
  assert.match(order,/\{confirmation\}\{copyConfirmation\}<\/P6Drawer>/);
  for(const hasDraft of [
    orderDraftHasReferenceData([{}],'',{},false),orderDraftHasReferenceData([],'manual scope',{},false),
    orderDraftHasReferenceData([],'',{paymentTerms:'net 30'},false),orderDraftHasReferenceData([],'',{},true),
  ]){
    assert.equal(hasDraft,true);
    let decision:(allowed:boolean)=>void=()=>assert.fail('Missing confirmation');
    const events:string[]=[];
    const lock={current:false};
    const pending=confirmOrderDraftReplacement(lock,hasDraft,()=>new Promise(resolve=>{decision=resolve;}),()=>events.push('replaced'));
    await confirmOrderDraftReplacement(lock,true,()=>assert.fail('Concurrent replacement should not ask'),()=>events.push('second'));
    assert.equal(events.length,0);
    decision(false);
    await pending;
    assert.equal(events.length,0);
    await confirmOrderDraftReplacement(lock,hasDraft,async()=>true,()=>events.push('replaced'));
    assert.deepEqual(events,['replaced']);
  }
  let replaced=false;
  await confirmOrderDraftReplacement({current:false},orderDraftHasReferenceData([],' ',{},false),()=>assert.fail('Clean draft should not ask'),()=>{replaced=true;});
  assert.equal(replaced,true);
  const golden=readFileSync('src/components/golden/GoldenPage.tsx','utf8');
  assert.match(golden,/querySelectorAll<HTMLFormElement>/);
  assert.match(golden,/forms\.some\(form=>form\.dataset\.p6FormDirty==="true"\)/);
});
