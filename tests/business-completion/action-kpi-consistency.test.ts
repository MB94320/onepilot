import {test} from 'node:test';
import assert from 'node:assert/strict';
import {qualityActionIsOpen,qualityActionDueDate,qualityPlanKpis} from '../../src/lib/business/qualityRecords.ts';
test('open actions include execution and critical reservations without fabricated closure',()=>{
 assert.equal(qualityActionIsOpen({status:'in_progress'}),true);
 assert.equal(qualityActionIsOpen({status:'done',priority:'critical'}),true);
 assert.equal(qualityActionIsOpen({status:'closed',priority:'critical'}),true);
 assert.equal(qualityActionIsOpen({status:'closed',priority:'medium'}),false);
 assert.equal(qualityActionIsOpen({status:'open',archived_at:'2026-10-01'}),false);
 assert.equal(qualityActionIsOpen({status:'closed',priority:'critical',closure_validated:true,closure_validated_by:'actor',closure_validated_at:'2026-10-01',closed_at:'2026-10-01',proof_reference:'QA proof'}),false);
});
test('all action KPIs use the revised deadline and keep absence distinct from overdue',()=>{
 const actions=[{status:'open',due_date:'2026-10-01',replanned_due_date:'2026-10-22'}, {status:'in_progress',due_date:null}, {status:'closed',priority:'critical',due_date:'2026-10-10'}];
 assert.equal(qualityActionDueDate(actions[0]),'2026-10-22');
 assert.equal(qualityActionDueDate(actions[1]),null);
 const kpi=qualityPlanKpis([],actions,[],'2026-10-18');
 assert.equal(kpi.actions.open,3); assert.equal(kpi.actions.late,1); assert.equal(kpi.actions.withoutDeadline,1); assert.equal(kpi.actions.dueSoon,1); assert.equal(kpi.actions.closed,0);
});

test('les actions sans échéance, du jour et replanifiées ne deviennent pas en retard',()=>{
 const actions=[
  {status:'open',due_date:null},
  {status:'open',due_date:'2026-11-01',replanned_due_date:'2026-11-12'},
  {status:'open',due_date:'2026-11-11'},
  {status:'done',priority:'critical',due_date:'2026-11-08'},
  {status:'done',priority:'normal',due_date:'2026-11-08'},
  {status:'closed',priority:'critical',due_date:'2026-11-08',closure_validated:true,closure_validated_by:'qa',closure_validated_at:'2026-11-09',closed_at:'2026-11-09',proof_reference:'QA'},
  {status:'open',due_date:'2026-11-08',archived_at:'2026-11-09'},
 ];
 const result=qualityPlanKpis([],actions,[],'2026-11-11').actions;
 assert.deepEqual([result.open,result.late,result.withoutDeadline],[4,1,1]);
});
