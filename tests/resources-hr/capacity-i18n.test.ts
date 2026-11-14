import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatHrCapacityHours,formatHrCapacityNumber,getHrCapacityCopy,hrCapacityDiagnostic} from '../../src/components/hr/HrCapacityCopy.ts';

test('capacity register and alerts expose matching FR/EN copy',()=>{
 const fr=getHrCapacityCopy('FR'),en=getHrCapacityCopy('EN');
 assert.equal(fr.table.label,'Ressources et capacité');
 assert.equal(en.table.label,'Resources and capacity');
 assert.equal(fr.alerts.warning,'À arbitrer');
 assert.equal(en.alerts.warning,'To arbitrate');
 assert.match(en.table.legend('2026-11-01','2026-11-30'),/assigned ≠ planned ≠ actual/);
 assert.match(en.alerts.legend('2026-11-01','2026-11-30'),/Missing actuals are neither zero/);
 assert.equal(fr.assignment.unavailable,'Contexte de l’affectation indisponible');
 assert.equal(en.assignment.clear,'Clear assignment context');
});

test('capacity formats and diagnostics localize presentation without inventing measures',()=>{
 assert.equal(formatHrCapacityHours(null,'FR'),'Non renseigné');
 assert.equal(formatHrCapacityHours(null,'EN'),'Not provided');
 assert.equal(formatHrCapacityNumber(1234.5,'FR'),'1 234,5');
 assert.equal(formatHrCapacityNumber(1234.5,'EN'),'1,234.5');
 const base={inactiveAssignment:false,overload:0,eligible:true,capacity:35};
 assert.equal(hrCapacityDiagnostic(base,'EN'),'Capacity provided');
 assert.equal(hrCapacityDiagnostic({...base,overload:2},'FR'),'Surcharge');
 assert.equal(hrCapacityDiagnostic({...base,capacity:null},'EN'),'Capacity not provided');
});

test('capacity consumers keep routes, scope keys, and permission boundaries',()=>{
 const panel=readFileSync(new URL('../../src/components/hr/ResourceCapacityPanel.tsx',import.meta.url),'utf8');
 const alerts=readFileSync(new URL('../../src/components/hr/ResourceWorkforceAlerts.tsx',import.meta.url),'utf8');
 for(const source of [panel,alerts]){
  assert.match(source,/useP6SelectorLanguage\(\)/);
  assert.match(source,/canCopy=\{cap\.canExport\}/);
  assert.match(source,/canExport=\{cap\.canExport\}/);
 }
 assert.match(panel,/\/rh\/ressources\?resource=/);
 assert.match(panel,/onClearUnavailableAssignment&&<P6CoverageNotice[^>]+title=\{copy.assignment.unavailable\}/);
 assert.match(alerts,/charge\?charge_view=needs&projectId=/);
});
