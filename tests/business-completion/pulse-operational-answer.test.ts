import assert from 'node:assert/strict';
import test from 'node:test';
import { pulseBusinessScope, pulseFinanceScope } from '../../src/lib/business/pulseFinanceAnswer.ts';
import { pulseCapacityDateRange, pulseCapacityReply, pulseRiskReply } from '../../src/lib/business/pulseOperationalAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';
import { executiveRiskWithEvidence } from '../../src/lib/pilotage/executiveSignals.ts';

const riskId = '706453a2-d06b-4b3a-5e3b-c5a6d47a962e';
const projectId = 'd6165811-4fe4-43ee-ac8c-1c5210642d9d';
const risk = {id:riskId,project_id:projectId,code:'RISK-2027-001',title:'Retard de réception',status:'open',probability:2,impact:3};

test('Pulse ranks the readable ASTERIA score without classifying it as critical or proving full scope', () => {
  const answer = pulseRiskReply({ language:'FR', organization:'ASTERIA', tenantPath:'/asteria-industries',
    rows:[risk], period:null, projectIds:[projectId] });
  assert.equal(answer.status, 'answered');
  assert.match(answer.answer, /0 atteignant le seuil critique/);
  assert.match(answer.answer, /RISK-2027-001.+6\/16 \(Significatif\)/);
  assert.match(answer.answer, /couverture du portefeuille entier reste à confirmer/);
  assert.equal(new URL(answer.links[1].href, 'https://example.test').searchParams.get('riskRecord'), riskId);
  assert.equal(executiveRiskWithEvidence([risk]).evidence.confirmedCount, 0);
});

test('Pulse excludes closed threats and retains explicitly incomplete ranking', () => {
  const answer = pulseRiskReply({ language:'EN', organization:'ASTERIA', tenantPath:'/asteria-industries', period:'2027-04', projectIds:[], rows:[
    {...risk, status:'closed'},
    {...risk, id:'706453a2-d06b-4b3a-5e3b-c5a6d47a9630', status:'mitigating', impact:null},
  ] });
  assert.equal(answer.status, 'insufficient');
  assert.match(answer.answer, /review dates in Apr 2027/);
  assert.match(answer.answer, /No readable open threat has a confirmed score/);
  assert.equal(answer.links.length, 1);
});

test('Pulse quotes NEXA availability only for the measured project and dates', () => {
  const answer = pulseCapacityReply({ language:'FR', organization:'NEXA', tenantPath:'/nexa-conseil',
    project:{id:projectId,code:'PRJ-2026-004'},
    metrics:{periodStart:'2027-03-01',periodEnd:'2027-03-05',status:'complete',
      contractualHours:28,absenceHours:4,netHours:24,assignedHours:8,availableHours:16,undercoverageHours:8},
  });
  assert.equal(answer.status, 'answered');
  assert.match(answer.answer, /Capacité disponible après affectations : 16,00 h/);
  assert.match(answer.answer, /ressource partagée une seule fois/);
  assert.equal(new URL(answer.links[0].href,'https://example.test').searchParams.get('capacity_to'),'2027-03-05');
});

test('Operational topics and follow-up scope preserve finance question handling', () => {
  assert.equal(pulseOperationalTopic('Quels sont les risques prioritaires ?'), 'risks');
  assert.equal(pulseOperationalTopic('Quelle est notre capacité disponible ?'), 'capacity');
  assert.equal(pulseOperationalTopic('Quelle est ma marge ?'), null);
  const input = {question:'Et en avril 2027 ?',previousQuestion:'Risques PRJ-2026-007',language:'FR' as const,context:{}};
  assert.deepEqual(pulseBusinessScope(input), {refs:['PRJ-2026-007'],client:null,period:'2027-04'});
  assert.equal(pulseFinanceScope({...input,previousQuestion:'Quelle est notre marge ?'})?.intent,'margin');
  assert.deepEqual(pulseCapacityDateRange('Capacité du 2027-03-01 au 2027-03-05'), {from:'2027-03-01',to:'2027-03-05'});
  assert.equal(pulseCapacityDateRange('Capacité du 2027-02-29 au 2027-03-05'), false);
});
