import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {pilotageMonthlyObjectiveMeasurements, pilotageObjectiveProgress} from "../../src/lib/pilotage/objectiveMeasurements.ts";
import {objectiveMeasurementHistory,sameObjectiveMeasurementHistory} from "../../src/lib/pilotage/objectiveMeasurementHistory.ts";
import {getPilotageSignalsCopy} from "../../src/components/pilotage/pilotageSignalsCopy.ts";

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
    {key:"2026-10",values:{"OBJ-A":14},ambiguousCodes:[]},
    {key:"2026-11",values:{"OBJ-A":0,"OBJ-B":21.5},ambiguousCodes:[]},
  ];
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives, measurements, "2026-12-31"), expected);
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives, measurements.slice().reverse(), "2026-12-31"), expected);
});

test("la trajectoire as-of exclut les mesures futures sans perdre le zéro daté à la borne", () => {
  const objectives = new Map([["A", "OBJ-A"]]);
  const measurements = [
    {objective_id:"A",measured_on:"2026-11-13",measured_value:12},
    {objective_id:"A",measured_on:"2026-11-14",measured_value:0},
    {objective_id:"A",measured_on:"2026-11-15",measured_value:99},
    {objective_id:"A",measured_on:"2026-12-01",measured_value:120},
  ];
  const expected=[{key:"2026-11",values:{"OBJ-A":0},ambiguousCodes:[]}];
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,measurements,"2026-11-14"),expected);
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,measurements.slice().reverse(),"2026-11-14"),expected);
  assert.throws(()=>pilotageMonthlyObjectiveMeasurements(objectives,measurements,"2026-02-30"),/Date métier invalide/);
});

test("la trajectoire consolide les doublons identiques mais neutralise les relevés divergents du même jour", () => {
  const objectives = new Map([["A", "OBJ-A"], ["B", "OBJ-B"]]);
  const measurements = [
    {objective_id:"A",measured_on:"2026-11-10",measured_value:0,target_value:10},
    {objective_id:"A",measured_on:"2026-11-10",measured_value:"0",target_value:"10"},
    {objective_id:"B",measured_on:"2026-11-10",measured_value:0,target_value:10},
    {objective_id:"B",measured_on:"2026-11-10",measured_value:5,target_value:10},
  ];
  const expected = [{key:"2026-11",values:{"OBJ-A":0,"OBJ-B":null},ambiguousCodes:["OBJ-B"]}];
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,measurements,"2026-11-30"),expected);
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,measurements.slice().reverse(),"2026-11-30"),expected);

  const later = measurements.concat({objective_id:"B",measured_on:"2026-11-20",measured_value:7,target_value:10});
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,later,"2026-11-30"),
    [{key:"2026-11",values:{"OBJ-A":0,"OBJ-B":7},ambiguousCodes:[]}]);
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,later.slice().reverse(),"2026-11-30"),
    [{key:"2026-11",values:{"OBJ-A":0,"OBJ-B":7},ambiguousCodes:[]}]);

  const targetConflict = [
    {objective_id:"A",measured_on:"2026-11-10",measured_value:0,target_value:10},
    {objective_id:"A",measured_on:"2026-11-10",measured_value:0,target_value:11},
  ];
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,targetConflict,"2026-11-30"),
    [{key:"2026-11",values:{"OBJ-A":null},ambiguousCodes:["OBJ-A"]}]);
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,targetConflict.slice().reverse(),"2026-11-30"),
    [{key:"2026-11",values:{"OBJ-A":null},ambiguousCodes:["OBJ-A"]}]);
});

test("la trajectoire d’une année ignore les conflits hors périmètre et conserve ses mois qualifiés", () => {
  const objectives = new Map([["A", "OBJ-A"]]);
  const measurements = [
    {objective_id:"A",measured_on:"2025-12-10",measured_value:3,target_value:10},
    {objective_id:"A",measured_on:"2025-12-10",measured_value:4,target_value:10},
    {objective_id:"A",measured_on:"2026-01-15",measured_value:0,target_value:10},
  ];
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(objectives,measurements,"2026-12-31","2026"),[
    {key:"2026-01",values:{"OBJ-A":0},ambiguousCodes:[]},
  ]);
  assert.throws(()=>pilotageMonthlyObjectiveMeasurements(objectives,measurements,"2026-12-31","26"),/Année métier invalide/);
});

test("une mesure récente non renseignée ne devient ni zéro ni une mesure plus ancienne", () => {
  assert.deepEqual(pilotageMonthlyObjectiveMeasurements(new Map([["A", "OBJ-A"]]), [
    {objective_id:"A",measured_on:"2026-11-02",measured_value:30},
    {objective_id:"A",measured_on:"2026-11-22",measured_value:null},
  ], "2026-11-30"), [{key:"2026-11",values:{"OBJ-A":null},ambiguousCodes:[]}]);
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

test("l’historique restitue zéro, cible au relevé et provenance autorisée sans exporter le snapshot brut", () => {
  const first = {
    id: "11111111-1111-4111-8111-111111111111", measured_on: "2026-11-20",
    measured_value: "0", target_value: "34.1234", confidence_percent: "0", source_module: "projets",
    source_reference: "PV-ATLAS-2026-10", source_period: "2026-10", source_unit: "%", management_comment: "Relevé contrôlé", source_snapshot: {hidden: true},
  };
  const second = {
    id: "22222222-2222-4222-8222-222222222222", measured_on: "2026-09-25",
    measured_value: null, target_value: "", confidence_percent: 101, source_module: "__proto__",
    source_period: "2026-21", source_unit: "", management_comment: "  ",
  };
  assert.deepEqual(objectiveMeasurementHistory([first, second], 2), {
    items: [
      {id: first.id, date: first.measured_on, observed: 0, target: 34.1234, confidence: 0, source: "projects", sourceReference: "PV-ATLAS-2026-10", sourcePeriod: "2026-10", unit: "%", comment: "Relevé contrôlé"},
      {id: second.id, date: second.measured_on, observed: null, target: null, confidence: null, source: null, sourceReference: null, sourcePeriod: null, unit: null, comment: null},
    ],
    total: 2,
    complete: true,
  });
  assert.equal(objectiveMeasurementHistory([first], 101).complete, false);
  assert.equal(objectiveMeasurementHistory([first], null).complete, false);
  assert.equal(objectiveMeasurementHistory([{...first, measured_on: "2026-02-30"}], 1).complete, false);
  assert.deepEqual(objectiveMeasurementHistory([], 0), {items: [], total: 0, complete: true});
});

test("une relecture complète autorise le même registre mais refuse une mesure, une provenance ou une couverture devenue obsolète",()=>{
  const row={id:"11111111-1111-4111-8111-111111111111",measured_on:"2026-11-20",measured_value:0,target_value:34,confidence_percent:80,source_module:"finance",source_reference:"FIN-2026-11",source_period:"2026-11",source_unit:"%",management_comment:"Contrôlé"};
  const rendered=objectiveMeasurementHistory([row],1);
  assert.equal(sameObjectiveMeasurementHistory(rendered,objectiveMeasurementHistory([{...row}],1)),true);
  assert.equal(sameObjectiveMeasurementHistory(rendered,objectiveMeasurementHistory([{...row,measured_value:1}],1)),false);
  assert.equal(sameObjectiveMeasurementHistory(rendered,objectiveMeasurementHistory([{...row,source_reference:"FIN-2026-12"}],1)),false);
  assert.equal(sameObjectiveMeasurementHistory(rendered,objectiveMeasurementHistory([row],2)),false);
  assert.equal(sameObjectiveMeasurementHistory(rendered,undefined),false);
});

test("la fiche monte un historique en lecture seule filtré par objectif, organisation et projet, avec droits frais à l’export", () => {
  const route = readFileSync("src/app/api/organizations/[orgId]/pilotage/objectives/[objectiveId]/measurements/route.ts", "utf8");
  const panel = readFileSync("src/components/pilotage/ObjectiveMeasurementHistory.tsx", "utf8");
  const register = readFileSync("src/components/pilotage/PilotageModulePage.tsx", "utf8");
  assert.match(register, /measured_value:row\.measured_value, target_value:row\.target_value/);
  assert.match(register, /pilotageMonthlyObjectiveMeasurements\(codes, measurementRows, undefined, year\)/);
  assert.match(register, /year=\{objectiveYear\}/);
  assert.match(register, /ambiguousMeasurementCount > 0[\s\S]*?<P6CoverageNotice title=\{copy\.ambiguousTitle\}/);
  assert.doesNotMatch(route, /export (?:async )?function (?:POST|PUT|PATCH|DELETE)|\.(?:insert|update|upsert|delete)\(/);
  assert.ok(route.indexOf("await pilotageReadAuthority(") < route.indexOf("await createClient()"));
  assert.match(route, /allowedModules\.includes\('projects'\)/);
  assert.match(route, /pilotageRowsForProject\(\[objective\.data\], 'objectives', project\.projectId\)/);
  assert.match(route, /\.eq\('organization_id', organizationId\)\.eq\('id', objectiveId\)\.is\('archived_at', null\)/);
  assert.match(route, /\.eq\('organization_id', organizationId\)\.eq\('objective_id', objectiveId\)/);
  assert.match(route, /Cache-Control': 'private, no-store'/);
  assert.match(route, /count: 'exact'/);
  assert.match(panel, /requestPilotageAuthority\(orgId, 'objectives', 'export'\)/);
  assert.match(panel, /sameObjectiveMeasurementHistory\(rendered,result\.data\)/);
  assert.doesNotMatch(panel, /result\.data !== data/);
  assert.match(panel, /canExport=\{canExport && Boolean\(data\?\.complete\)\}/);
  assert.match(panel, /status === '401' \? labels\.auth : status === '403' \? labels\.denied/);
  assert.match(panel, /const data = error \|\| history\.isFetching \? undefined : history\.data/);
  assert.match(panel, /Historique des mesures/);
  assert.match(panel, /Measurement history/);
  assert.match(register, /<ObjectiveMeasurementHistory orgId=\{orgId\} objectiveId=\{selectedInScope\.id\} projectId=\{projectScope\?\.projectId/);
  assert.match(register, /<PilotageMeasuredPlot><LineChart data=\{data\}>/);
});

test("le graphique mensuel localise le titre, les états, l’axe et les colonnes exportées", () => {
  const fr = getPilotageSignalsCopy('FR').historyChart;
  const en = getPilotageSignalsCopy('EN').historyChart;
  assert.equal(fr.title, 'Trajectoire mensuelle des objectifs');
  assert.equal(en.title, 'Monthly objective history');
  assert.match(fr.ambiguous(1),/valeurs ou cibles contradictoires/);
  assert.match(en.ambiguous(1),/conflicting values or targets/);
  assert.deepEqual(Object.keys(fr), Object.keys(en));
  assert.ok(Object.values(en).every(Boolean));
  const register = readFileSync("src/components/pilotage/PilotageModulePage.tsx", "utf8");
  assert.match(register, /formatP6Month\(key \+ '-01', \{locale\}\)/);
  assert.match(register, /columnLabels: \{month: copy\.period, key: copy\.periodKey\}/);
  assert.match(register, /<YAxis tickFormatter=\{value => measurement\.format\(value\)\}/);
  assert.match(register, /<Tooltip formatter=\{value => typeof value === 'number' \? measurement\.format\(value\)/);
});
