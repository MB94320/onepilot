import {staffingCandidateMeasuredFit,type staffingCandidateDecision} from './resourceStaffingCandidates.ts';
import {staffingRecordId} from './staffingRecordNavigation.ts';

export const staffingScoreCriteria=['skills','availability','role','mobility','economics'] as const;
type Criterion=typeof staffingScoreCriteria[number];
type Decision=ReturnType<typeof staffingCandidateDecision>;

export const staffingScoreDefaultWeights={skills:'35',availability:'30',role:'15',mobility:'10',economics:'10'} as const;
type ScoreWeights=Record<Criterion,string>;

export type StaffingProfileEvidence={job_id:string|null;function_id:string|null};
type CriterionEvidence={state:'verified';share:number}|{state:'unverified'|'notApplicable'};
const unresolved={state:'unverified'} as const;
const notApplicable={state:'notApplicable'} as const;

export function parseStaffingScoreWeight(value:string):number|null{
 return /^(0|[1-9][0-9]?|100)$/.test(value)?Number(value):null;
}

function professionalMatch(
 scope:NonNullable<Decision['scope']>,profile:StaffingProfileEvidence|null,
):CriterionEvidence{
 const pairs=[[scope.requested_job_id,profile?.job_id],[scope.requested_function_id,profile?.function_id]];
 if(pairs.some(([required])=>required===undefined))return unresolved;
 const requirements=pairs.filter(([required])=>required!==null);
 if(!requirements.length)return notApplicable;
 const canonical=requirements.map(([required,observed])=>[staffingRecordId(required),staffingRecordId(observed)]);
 if(canonical.some(([required,observed])=>!required||!observed))return unresolved;
 return {state:'verified',share:canonical.filter(([required,observed])=>required===observed).length/canonical.length};
}

/** Unknown criteria stay visible and receive no attributed contribution.
 * Weight changes affect the read-only evaluation, never search eligibility. */
export function staffingCandidateScore(
 decision:Decision,profile:StaffingProfileEvidence|null,weights:ScoreWeights,
){
 const scope=decision.scope;
 const available=!!scope&&staffingCandidateMeasuredFit(decision);
 const evidence:Record<Criterion,CriterionEvidence>={
  skills:decision.skill==='skillCovered'?{state:'verified',share:1}:decision.skill==='noRequirements'?notApplicable:unresolved,
  availability:decision.capacity==='capacityCovered'?{state:'verified',share:1}:unresolved,
  role:scope?professionalMatch(scope,profile):unresolved,
  mobility:decision.work?.state==='verified'?{state:'verified',share:1}:unresolved,
  economics:unresolved,
 };
 const requested=staffingScoreCriteria.map(key=>({key,weight:parseStaffingScoreWeight(weights[key]),evidence:evidence[key]}));
 const weightTotal=requested.reduce((sum,row)=>sum+(row.evidence.state==='notApplicable'?0:row.weight??0),0);
 const configured=weightTotal>0&&requested.every(row=>row.weight!==null);
 const breakdown=requested.map(row=>{
  const normalizedWeight=configured&&row.evidence.state!=='notApplicable'?(row.weight??0)*100/weightTotal:null;
  const points=available&&normalizedWeight!==null&&row.evidence.state==='verified'?row.evidence.share*normalizedWeight:null;
  return {key:row.key,state:row.evidence.state,share:row.evidence.state==='verified'?row.evidence.share:null,normalizedWeight,points};
 });
 const coverage=breakdown.reduce((sum,row)=>sum+(row.points!==null?row.normalizedWeight??0:0),0);
 const points=breakdown.reduce((sum,row)=>sum+(row.points??0),0);
 return {
  breakdown,
  configured,
  coverage:available&&configured?coverage:null,
  provenPoints:available&&configured&&coverage>0?points:null,
  complete:available&&configured&&breakdown.every(row=>!row.normalizedWeight||row.points!==null),
 };
}

type StaffingScoreRank=Pick<ReturnType<typeof staffingCandidateScore>,'provenPoints'|'coverage'>;

/** Order the already eligible suggestions by what can be verified.
 * A missing score is distinct from a measured score of zero. */
export function compareStaffingScoreEvidence(a:StaffingScoreRank|null,b:StaffingScoreRank|null){
 const pointsA=a?.provenPoints??-1,pointsB=b?.provenPoints??-1;
 return pointsB-pointsA||(b?.coverage??0)-(a?.coverage??0);
}
