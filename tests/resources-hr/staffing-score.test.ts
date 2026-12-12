import {test} from 'node:test';
import assert from 'node:assert/strict';
import {staffingCandidateDecision,staffingCandidateScope} from '../../src/lib/hr/resourceStaffingCandidates.ts';
import {staffingCandidateScore,staffingScoreDefaultWeights,parseStaffingScoreWeight} from '../../src/lib/hr/resourceStaffingScore.ts';

const organizationId='10000000-0000-4000-8000-000000000001';
const jobId='10000000-0000-4000-8000-000000000002';
const functionId='10000000-0000-4000-8000-000000000003';
const need={id:'20000000-0000-4000-8000-000000000001',project_id:'30000000-0000-4000-8000-000000000001',
 start_date:'2026-11-09',end_date:'2026-11-13',requested_hours:16,staffing_status:'open',
 requested_job_id:jobId,requested_function_id:functionId,
};
const match={organization_id:organizationId,staffing_need_id:need.id,project_id:need.project_id,
 start_date:need.start_date,end_date:need.end_date,requested_hours:need.requested_hours,
 required_skill_count:2,matched_skill_count:2,unknown_skill_count:0,skill_match_rate:1,
};
const decision=staffingCandidateDecision(staffingCandidateScope(match,need,organizationId),{eligible:true,mobilisable:20},16);
const profile={job_id:jobId,function_id:functionId};

test('Staffing scores verified contributions only and leaves other criteria unknown',()=>{
 const score=staffingCandidateScore(decision,profile,staffingScoreDefaultWeights);
 assert.equal(score.provenPoints,80);
 assert.equal(score.coverage,80);
 assert.equal(score.complete,false);
 assert.deepEqual(score.breakdown.map(row=>[row.key,row.state,row.normalizedWeight,row.points]),[
  ['skills','verified',35,35],['availability','verified',30,30],['role','verified',15,15],
  ['mobility','unverified',10,null],['economics','unverified',10,null],
 ]);
});

test('Staffing compares canonical job and function IDs and distinguishes mismatch from missing evidence',()=>{
 const mismatch=staffingCandidateScore(decision,{...profile,function_id:jobId},staffingScoreDefaultWeights);
 assert.equal(mismatch.breakdown[2].points,7.5);
 assert.equal(mismatch.provenPoints,72.5);
 const missing=staffingCandidateScore(decision,{...profile,function_id:null},staffingScoreDefaultWeights);
 assert.equal(missing.breakdown[2].state,'unverified');
 assert.equal(missing.breakdown[2].points,null);
 assert.equal(missing.coverage,65);
 const unspecified=staffingCandidateDecision(staffingCandidateScope(match,{...need,requested_function_id:null,requested_job_id:null},organizationId),{eligible:true,mobilisable:20},16);
 assert.equal(staffingCandidateScore(unspecified,null,staffingScoreDefaultWeights).breakdown[2].state,'notApplicable');
});

test('Staffing normalizes custom weights without creating a score from incomplete or incompatible cases',()=>{
 const weights={skills:'80',availability:'80',role:'0',mobility:'0',economics:'0'};
 const score=staffingCandidateScore(decision,null,weights);
 assert.equal(score.provenPoints,100);
 assert.equal(score.complete,true);
 assert.equal(score.breakdown[0].normalizedWeight,50);
 assert.equal(score.breakdown[1].normalizedWeight,50);
 assert.equal(staffingCandidateScore(decision,null,{...weights,skills:'bad'}).configured,false);
 assert.equal(staffingCandidateScore(decision,null,{...weights,skills:'0',availability:'0'}).configured,false);
 assert.equal(staffingCandidateScore({...decision,skill:'skillGap'},profile,{...weights,skills:'0'}).provenPoints,null);
 assert.equal(staffingCandidateScore({...decision,capacity:'capacityGap'},profile,{...weights,availability:'0'}).provenPoints,null);
 assert.equal(staffingCandidateScore({...decision,skill:'skillUnknown'},profile,weights).complete,false);
 assert.equal(staffingCandidateScore({...decision,scope:null},profile,weights).provenPoints,null);
 assert.equal(parseStaffingScoreWeight('100'),100);
 assert.equal(parseStaffingScoreWeight('101'),null);
 assert.equal(parseStaffingScoreWeight('2.5'),null);
 assert.equal(parseStaffingScoreWeight(''),null);
});
