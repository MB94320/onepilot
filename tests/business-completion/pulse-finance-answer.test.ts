
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pulseBusinessInput, pulseFinanceReply, pulseFinanceScope, type PulseFinanceRow } from '../../src/lib/business/pulseFinanceAnswer.ts';

const projects = new Map([['project-a','EUR'],['project-b','EUR']]);
const rows: PulseFinanceRow[] = [
  {id:'a',project_id:'project-a',period_start:'2026-11-01',production_amount:'100',actual_cost:'25'},
  {id:'b',project_id:'project-b',period_start:'2026-12-01',production_amount:'900',actual_cost:'725'},
];

const reply = (useRows: PulseFinanceRow[], projectCurrencies = projects) => pulseFinanceReply({
  language:'FR', organization:'ORION FREELANCE', tenantPath:'/orion-freelance',
  rows:useRows, projectCurrencies, intent:'margin', selectedMonth:null, client:null, projectIds:[], visibleProjectCount:3,
});

test('Pulse consolide le taux à partir des montants et distingue la couverture des projets', () => {
  const response = reply(rows);
  assert.equal(response.status,'answered');
  assert.match(response.answer,/Marge : 250,00/);
  assert.match(response.answer,/Taux de marge : 25,0 %/);
  assert.match(response.answer,/2 projet\(s\) couvert\(s\) sur 3/);
  assert.equal(response.links[0].href,'/orion-freelance/finance');
});

test('Pulse ne consolide pas les coûts manquants, devises mixtes et doublons mensuels', () => {
  assert.equal(reply([rows[0], {...rows[1],actual_cost:null}]).status,'insufficient');
  assert.equal(reply(rows,new Map([['project-a','EUR'],['project-b','USD']])).status,'insufficient');
  assert.equal(reply([rows[0],{...rows[0],id:'duplicate',period_start:'2026-11-19'}]).status,'insufficient');
  assert.equal(reply([]).status,'insufficient');
});

test('Pulse interprète un portefeuille et la relance temporelle sans conserver un projet implicite', () => {
  const input = pulseBusinessInput({
    question:'Quelle est la marge ORION tous projets confondus ?',language:'FR',
    context:{project:'PRJ-2026-003',period:'2026-11'},
  });
  assert.ok(input);
  assert.deepEqual(pulseFinanceScope(input,'2026-11-30'),{intent:'margin',refs:[],client:null,period:'2026-11'});
  const follow = pulseBusinessInput({
    question:'Et en décembre ?',previousQuestion:'Quelle est la marge de PRJ-2026-003 ?',language:'FR',
  });
  assert.ok(follow);
  assert.deepEqual(pulseFinanceScope(follow,'2026-11-30'),{intent:'margin',refs:['PRJ-2026-003'],client:null,period:'2026-12'});
  assert.equal(pulseBusinessInput({question:'Test',language:'FR',context:{client:'client-non-valide'}}),null);
  assert.equal(pulseBusinessInput({question:'Test',language:'FR',context:{tenant:'autre'}}),null);
});

test('a relative month crossing a year is resolved before the fixture fallback',()=>{
  const context={};
  assert.equal(pulseFinanceScope({question:'Quelle est la marge le mois prochain ?',language:'FR',context},'2026-12-01')?.period,'2027-01');
  assert.equal(pulseFinanceScope({question:'What was the margin last month?',language:'EN',context},'2027-01-02')?.period,'2026-12');
});

test('Pulse conserve le portefeuille lors de deux relances courtes sur la période', () => {
  const previousQuestion = 'Quelle est la marge sur tous les projets ?';
  const client = '00000000-0000-4000-8000-000000000012';
  for (const [question, period] of [['En novembre ?', '2026-11'], ['2026-12', '2026-12']]) {
    const input = {
      question, previousQuestion, language:'FR' as const,
      context:{project:'PRJ-2026-003', client, period:'2026-10'},
    };
    assert.deepEqual(pulseFinanceScope(input, '2026-12-02'), {intent:'margin', refs:[], client:null, period});
  }
  assert.deepEqual(pulseFinanceScope({
    question:'Qu’en est-il de PRJ-2026-004 en novembre ?', previousQuestion, language:'FR', context:{},
  }, '2026-12-02'), {intent:'margin', refs:['PRJ-2026-004'], client:null, period:'2026-11'});
});
