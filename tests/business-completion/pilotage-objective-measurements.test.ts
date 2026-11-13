import assert from "node:assert/strict";
import {test} from "node:test";
import {pilotageMonthlyObjectiveMeasurements, pilotageObjectiveProgress} from "../../src/lib/pilotage/objectiveMeasurements.ts";

test("la trajectoire conserve la mesure la plus récente de chaque objectif et mois dans les deux ordres de lecture", () => {
  const objectives = new Map([["A", "OBJ-A"], ["B", "OBJ-B"]]);
  const measurements = [
    {objective_id:"A",measured_on:"2026-11-30",measured_value:0},
    {objective_id:"A",measured_on:"2026-11-02",measured_value:34},
    {objective_id:"B",measured_on:"2026-11-24",measured_value:"21.5"},
    {objective_id:"A",measured_on:"2026-10-18",measured_value:14},
    {objective_id:"B",measured_on:"2026-12-40",measured_value:800},
    {objective_id:"hors-scope",measured_on:"2026-12-01",measured_value:800},
  ];
  const expected = [
    {key:"2026-10",values:{"OBJ-A":14}},
    {key:"2026-11",values:{"OBJ-A":0,"OBJ-B":21.5}},
  ];
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives, measurements), expected);
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives, measurements.slice().reverse()), expected);
});

test("une mesure récente non renseignée ne devient ni zéro ni une mesure plus ancienne", () => {
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(new Map([["A", "OBJ-A"]]), [
    {objective_id:"A",measured_on:"2026-11-02",measured_value:30},
    {objective_id:"A",measured_on:"2026-11-22",measured_value:null},
  ]), [{key:"2026-11",values:{"OBJ-A":null}}]);
});

test("la progression distingue zéro, valeur inconnue, réduction et cible égale au niveau initial", () => {
  assert.equal(pilotageObjectiveProgress({baseline_value:0,current_value:0,target_value:100}), 0);
  assert.equal(pilotageObjectiveProgress({baseline_value:10,current_value:5,target_value:0}), 50);
  assert.equal(pilotageObjectiveProgress({baseline_value:10,current_value:-1,target_value:0}), 100);
  assert.equal(pilotageObjectiveProgress({baseline_value:0,current_value:20,target_value:10}), 100);
  assert.equal(pilotageObjectiveProgress({baseline_value:0,current_value:null,target_value:10}), null);
  assert.equal(pilotageObjectiveProgress({baseline_value:null,current_value:0,target_value:10}), null);
  assert.equal(pilotageObjectiveProgress({baseline_value:0,current_value:10,target_value:""}), null);
  assert.equal(pilotageObjectiveProgress({baseline_value:10,current_value:8,target_value:10,improvement_direction:"decrease"}), 100);
  assert.equal(pilotageObjectiveProgress({baseline_value:10,current_value:12,target_value:10,improvement_direction:"decrease"}), 0);
});
