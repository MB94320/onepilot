import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pulseSkillWorkloadReply, summarizeStaffingSkills } from '../../src/lib/business/pulseSkillWorkloadAnswer.ts';
import { pulseOperationalTopic } from '../../src/lib/business/pulseOperationalTopic.ts';
import type { StaffingCapacityTotals } from '../../src/lib/projects/staffingCapacityTotals.ts';

const range = { from:'2027-03-01', to:'2027-03-05' };
const capacity: StaffingCapacityTotals = {
  status:'complete',periodStart:range.from,periodEnd:range.to,contractualHours:28,absenceHours:4,
  netHours:24,assignedHours:8,availableHours:16,undercoverageHours:8,
};
const pairs = [{needId:'need-a',resourceId:'person-a'},{needId:'need-a',resourceId:'person-b'},
  {needId:'need-b',resourceId:'person-a'},{needId:'need-b',resourceId:'person-b'}];
const projection = (index:number,required:number,matched:number,unknown:number) => ({
  staffing_need_id:pairs[index].needId,employee_id:pairs[index].resourceId,required_skill_count:required,
  matched_skill_count:matched,unknown_skill_count:unknown,
});

const scope = {...range,language:'FR',organization:'NEXA',tenantSlug:'nexa-conseil',
  project:{id:'test-project',code:'PRJ-2026-001'}} as const;

test('Only validated confirmed results count as covered or a proven gap in a linked population',()=>{
  const results = summarizeStaffingSkills(2,[...pairs,pairs[1]],[
    projection(0,2,2,0), projection(1,2,0,1), projection(2,2,1,1),
  ]);
  assert.deepEqual(results,{needCount:2,pairs:4,met:1,gap:1,unproven:2,withoutRequirement:0});
  assert.equal(summarizeStaffingSkills(2,pairs,[projection(0,2,2,1)]),null);
  assert.equal(summarizeStaffingSkills(2,pairs,[projection(0,2,2,0),projection(0,2,2,0)]),null);
  assert.equal(summarizeStaffingSkills(2,pairs,[{...projection(0,2,2,0),employee_id:'other'}]),null);
});

test('Pulse reuses staffing hours and never publishes assigned identities',()=>{
  const skills = summarizeStaffingSkills(2,pairs,[projection(0,2,1,0),projection(1,0,0,0)])!;
  const result = pulseSkillWorkloadReply({...scope,capacity,skills});
  assert.equal(result.status,'answered');
  assert.match(result.answer,/Capacité disponible après affectations : 16,00 h/);
  assert.match(result.answer,/Heures affectées : 8,00 h/);
  assert.match(result.answer,/1 ont un écart de niveau confirmé/);
  assert.match(result.answer,/2 manquent de preuve/);
  assert.doesNotMatch(result.answer,/person-[ab]/);
  assert.ok(result.links.some(link=>link.href.includes('capacity_from=2027-03-01')));
  assert.ok(result.links.some(link=>link.href.endsWith('resource_projection=skills')));
});

test('Each projection preserves refusal, unavailable and empty as distinct states',()=>{
  const blocked = pulseSkillWorkloadReply({...scope,language:'EN',capacity:'unavailable',skills:'restricted'});
  assert.equal(blocked.status,'insufficient');
  assert.equal(blocked.links.length,0);
  assert.match(blocked.answer,/Workload: source unavailable/);
  assert.match(blocked.answer,/Skills: access denied/);
  const empty = pulseSkillWorkloadReply({...scope,language:'EN',capacity:'restricted',skills:summarizeStaffingSkills(0,[],[])!});
  assert.match(empty.answer,/No readable open or partially staffed need/);
  const linked = pulseSkillWorkloadReply({...scope,capacity:'restricted',skills:summarizeStaffingSkills(2,[],[])!});
  assert.match(linked.answer,/Aucune affectation éligible liée/);
});

test('Skill and workload routing leaves independent capacity questions intact',()=>{
  assert.equal(pulseOperationalTopic('Compétences et charge du projet'),'skill-workload');
  assert.equal(pulseOperationalTopic('Skills and staffing capacity'),'skill-workload');
  assert.equal(pulseOperationalTopic('Capacité disponible'),'capacity');
});

test('Route reads constrained canonical projections without accessing personnel records',()=>{
  const router = readFileSync(new URL('../../src/app/api/organizations/[orgId]/ai/analyze/route.ts',import.meta.url),'utf8');
  const source = readFileSync(new URL('../../src/lib/server/pulseSkillWorkloadSource.ts',import.meta.url),'utf8');
  assert.match(router,/currentLevel !== 'aal2'/);
  assert.match(router,/operational === 'skill-workload'[\s\S]+readPulseSkillWorkload\(source/);
  assert.match(source,/readPulseScopedProject\(context/);
  assert.match(source,/p_module_key:'resources',p_permission_key:'READ'/);
  assert.match(source,/\.eq\('organization_id',tenantId\)\.eq\('project_id',projectId\)\.or\(filter\)/);
  assert.match(source,/p6one_project_staffing_capacity/);
  assert.doesNotMatch(source,/hr_employees|hr_employee_skills|full_name|loaded_hourly_cost|\.select\('\*'\)/);
});
