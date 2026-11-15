import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageDecisionCopy} from '../../src/components/pilotage/pilotageDecisionCopy.ts';
import {getPilotageSignalsCopy} from '../../src/components/pilotage/pilotageSignalsCopy.ts';
import {executiveObjectives,type ExecutiveObjective,type ExecutiveObjectiveMeasurement} from '../../src/lib/pilotage/executiveSignals.ts';

const objectiveId='11111111-1111-4111-8111-111111111111';
const objective:ExecutiveObjective={id:objectiveId,code:'OBJ-CASH',title:'Taux d’encaissement',status:'open',owner_name:'Finance',
 target_date:'2026-12-31',source_entity_id:null,source_module:'finance',baseline_value:40,current_value:50,target_value:80,
 improvement_direction:'increase',unit:'%'};
const reading=(measurements:ExecutiveObjectiveMeasurement[],row:ExecutiveObjective=objective)=>
 executiveObjectives([row],measurements,null,'2026','2026-11-15')[0];

test('two distinct dated readings expose a pre-due regression in the expected direction',()=>{
 const increase=reading([
  {id:'1',objective_id:objectiveId,measured_on:'2026-10-31',measured_value:60,target_value:80},
  {id:'2',objective_id:objectiveId,measured_on:'2026-11-15',measured_value:55,target_value:80},
 ]);
 assert.deepEqual([increase.previous,increase.previousMeasuredOn,increase.current,increase.measuredOn,increase.regressing,increase.attention],
  [60,'2026-10-31',55,'2026-11-15',true,'regressing']);

 const decrease=reading([
  {id:'1',objective_id:objectiveId,measured_on:'2026-10-31',measured_value:8,target_value:0},
  {id:'2',objective_id:objectiveId,measured_on:'2026-11-15',measured_value:12,target_value:0},
 ],{...objective,baseline_value:20,target_value:0,improvement_direction:'decrease'});
 assert.deepEqual([decrease.previous,decrease.current,decrease.regressing,decrease.attention],[8,12,true,'regressing']);
});

test('improvement, reached targets, conflicts and unknown directions never manufacture regression',()=>{
 const improved=reading([
  {id:'1',objective_id:objectiveId,measured_on:'2026-10-31',measured_value:55,target_value:80},
  {id:'2',objective_id:objectiveId,measured_on:'2026-11-15',measured_value:60,target_value:80},
 ]);
 assert.deepEqual([improved.regressing,improved.attention],[false,null]);

 const reached=reading([
  {id:'1',objective_id:objectiveId,measured_on:'2026-10-31',measured_value:90,target_value:80},
  {id:'2',objective_id:objectiveId,measured_on:'2026-11-15',measured_value:80,target_value:80},
 ]);
 assert.deepEqual([reached.progress,reached.regressing,reached.attention],[100,true,null]);

 const conflict=reading([
  {id:'1',objective_id:objectiveId,measured_on:'2026-10-31',measured_value:60,target_value:80},
  {id:'2',objective_id:objectiveId,measured_on:'2026-10-31',measured_value:61,target_value:80},
  {id:'3',objective_id:objectiveId,measured_on:'2026-11-15',measured_value:55,target_value:80},
 ]);
 assert.deepEqual([conflict.previous,conflict.previousMeasuredOn,conflict.regressing,conflict.attention],[null,null,false,null]);

 const unknown=reading([
  {id:'1',objective_id:objectiveId,measured_on:'2026-10-31',measured_value:60,target_value:80},
  {id:'2',objective_id:objectiveId,measured_on:'2026-11-15',measured_value:55,target_value:80},
 ],{...objective,improvement_direction:'stable'});
 assert.deepEqual([unknown.regressing,unknown.attention],[false,null]);
});

test('the selected exercise and as-of boundary own both readings',()=>{
 const result=reading([
  {id:'0',objective_id:objectiveId,measured_on:'2025-12-31',measured_value:90,target_value:80},
  {id:'1',objective_id:objectiveId,measured_on:'2026-10-31',measured_value:60,target_value:80},
  {id:'2',objective_id:objectiveId,measured_on:'2026-11-15',measured_value:55,target_value:80},
  {id:'3',objective_id:objectiveId,measured_on:'2026-11-16',measured_value:10,target_value:80},
 ]);
 assert.deepEqual([result.previousMeasuredOn,result.measuredOn,result.current],['2026-10-31','2026-11-15',55]);
});

test('the active cockpit and decision workspace localize and link the regressing objective',()=>{
 const dashboard=readFileSync('src/components/pilotage/PilotageExecutiveDashboard.tsx','utf8');
 const decisions=readFileSync('src/components/pilotage/PilotageDecisionWorkspace.tsx','utf8');
 assert.match(dashboard,/const regressingObjectives = objectives\.rows\.filter\(row => row\.attention === 'regressing'\)/);
 assert.match(dashboard,/rows: regressingObjectives, title: signalsCopy\.regressingObjectives/);
 assert.match(decisions,/row\.attention==='regressing'&&row\.previousMeasuredOn&&row\.measuredOn/);
 assert.equal(getPilotageDecisionCopy('FR').objectiveReasons.regressing,'Trajectoire en régression');
 assert.equal(getPilotageDecisionCopy('EN').objectiveReasons.regressing,'Regressing trajectory');
 assert.match(getPilotageSignalsCopy('FR').regressingObjectivesDetail,/deux derniers relevés datés/);
 assert.match(getPilotageSignalsCopy('EN').regressingObjectivesDetail,/two latest dated readings/);
});
