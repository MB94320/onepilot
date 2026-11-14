import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {getPilotageReportsCopy} from '../../src/components/pilotage/pilotageReportsCopy.ts';
import {pilotageRecordMatchesEndDate,pilotageRegisterFilterDate} from '../../src/lib/pilotage/registerDateFilter.ts';

test('the Pilotage boundary accepts canonical business dates only',()=>{
  assert.equal(pilotageRegisterFilterDate('2026-11-30'),'2026-11-30');
  assert.equal(pilotageRegisterFilterDate(' 2028-02-29 '),'2028-02-29');
  assert.equal(pilotageRegisterFilterDate('2026-02-29'),null);
  assert.equal(pilotageRegisterFilterDate('2026-2-01'),null);
  assert.equal(pilotageRegisterFilterDate('2026-11-30T10:00:00Z'),null);
});

test('a due-date filter excludes undated and malformed objectives',()=>{
  const boundary='2026-11-30';
  assert.equal(pilotageRecordMatchesEndDate('objectives',{target_date:'2026-11-30'},boundary),true);
  assert.equal(pilotageRecordMatchesEndDate('objectives',{target_date:'2026-12-01'},boundary),false);
  assert.equal(pilotageRecordMatchesEndDate('objectives',{target_date:null},boundary),false);
  assert.equal(pilotageRecordMatchesEndDate('objectives',{target_date:'historical'},boundary),false);
});

test('a report filter uses period end, not its start or an absent date',()=>{
  const boundary='2026-10-31';
  assert.equal(pilotageRecordMatchesEndDate('reports',{period_start:'2026-10-01',period_end:'2026-10-31'},boundary),true);
  assert.equal(pilotageRecordMatchesEndDate('reports',{period_start:'2026-09-01',period_end:'2026-11-01'},boundary),false);
  assert.equal(pilotageRecordMatchesEndDate('reports',{period_start:'2026-01-01',period_end:null},boundary),false);
  assert.equal(pilotageRecordMatchesEndDate('reports',{period_end:'2026-02-30'},boundary),false);
});

test('an absent or malformed URL boundary does not create a hidden filter',()=>{
  for(const boundary of ['',null,'not-a-date','2026-13-01']){
    assert.equal(pilotageRecordMatchesEndDate('objectives',{target_date:null},boundary),true);
    assert.equal(pilotageRecordMatchesEndDate('reports',{period_end:'invalid'},boundary),true);
  }
});

test('the active registers use mode-specific dates while a selected objective keeps its complete history',()=>{
  const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  const history=readFileSync('src/components/pilotage/ObjectiveMeasurementHistory.tsx','utf8');
  assert.match(page,/const effectiveEnd=pilotageRegisterFilterDate\(end\)/);
  assert.match(page,/pilotageRecordMatchesEndDate\(mode,row,effectiveEnd\)/);
  assert.match(page,/value=\{effectiveEnd\?\?""\}/);
  assert.match(page,/const selectedInScope = selectedId \? rows\.find/);
  assert.match(page,/<ObjectiveMeasurementHistory orgId=\{orgId\} objectiveId=\{selectedInScope\.id\}/);
  assert.match(history,/toutes périodes/);
  assert.match(history,/across all periods/);
  const fr=getPilotageReportsCopy('FR'),en=getPilotageReportsCopy('EN');
  assert.equal(fr.filters.reportEnd,'Fin de période au plus tard');
  assert.equal(fr.filters.objectiveDue,'Échéance au plus tard');
  assert.equal(en.filters.reportEnd,'Period ending by');
  assert.equal(en.filters.objectiveDue,'Due by');
});
