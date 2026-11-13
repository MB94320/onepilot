import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseOpportunityAmount} from '../../src/lib/business/opportunityAmount.ts';
import {businessErrors,validateBusinessCommand} from '../../src/lib/business/command.ts';

const requestId='a5700000-0000-4000-8000-000000000011';
const command=(operation:string,payload:Record<string,unknown>)=>({operation,payload,requestId,targetId:null,reason:'QA validation locale sans écriture'});

test('missing revenue never becomes zero; zero remains an explicit valid amount',()=>{
  for(const value of [undefined,null,'','   '])assert.throws(()=>parseOpportunityAmount(value),/OPPORTUNITY_AMOUNT_REQUIRED/);
  assert.equal(parseOpportunityAmount(0),0);assert.equal(parseOpportunityAmount('0'),0);
  assert.equal(parseOpportunityAmount('1250.75'),1250.75);
});

test('invalid economic values are refused, not silently coerced',()=>{
  for(const value of [true,false,[],{},-1,'-0.01','NaN','Infinity',Infinity,NaN])assert.throws(()=>parseOpportunityAmount(value),/OPPORTUNITY_AMOUNT_INVALID/);
});

test('API command boundary refuses omitted create amounts and blank/null updates',()=>{
  assert.throws(()=>validateBusinessCommand(command('CREATE_OPPORTUNITY',{})),/OPPORTUNITY_AMOUNT_REQUIRED/);
  for(const value of ['',null,'   '])assert.throws(()=>validateBusinessCommand(command('UPDATE_OPPORTUNITY',{amount:value})),/OPPORTUNITY_AMOUNT_REQUIRED/);
  for(const operation of ['CREATE_OPPORTUNITY','UPDATE_OPPORTUNITY'])assert.equal(validateBusinessCommand(command(operation,{amount:0})).payload.amount,0);
});

test('partial updates and unrelated operations do not acquire an amount requirement',()=>{
  assert.deepEqual(validateBusinessCommand(command('UPDATE_OPPORTUNITY',{title:'QA'})).payload,{title:'QA'});
  assert.deepEqual(validateBusinessCommand(command('CREATE_PROJECT',{title:'QA'})).payload,{title:'QA'});
});

test('form and server use the same explicit amount contract and readable errors',()=>{
  const source=readFileSync(new URL('../../src/components/p6/P6BusinessWorkspace.tsx',import.meta.url),'utf8');
  assert.match(source,/amount:parseOpportunityAmount\(fields\.amount\)/);
  assert.doesNotMatch(source,/amount:fields\.amount\?Number\(fields\.amount\):0/);
  assert.match(source,/field\('amount',`\$\{text\('Montant estimé','Estimated amount'\)\}[^\n]+,'number',true\)/);
  assert.match(businessErrors.OPPORTUNITY_AMOUNT_REQUIRED,/absente ne vaut pas zéro/);
});

test('native number controls allow monetary fractions without relaxing integer probability',()=>{
  const source=readFileSync(new URL('../../src/components/p6/P6BusinessWorkspace.tsx',import.meta.url),'utf8');
  assert.match(source,/step=\{type==='number'&&\(key==='amount'\|\|key==='estimatedCost'\)\?'any':undefined\}/);
  assert.match(source,/!\/\^\\d\+\$\/.test\(fields\.probability\)/);
  assert.equal(parseOpportunityAmount('1250.75'),1250.75);
});
