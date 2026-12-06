import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {p6ExportDisplayValue} from '../../src/lib/p6-ui/exportDisplay.ts';
import {
  getHrAbsenceCopy,
  hrAbsenceAmount,
  hrAbsenceDate,
  hrAbsenceDecisionError,
  hrAbsenceSaveError,
  hrAbsenceStatusLabel,
  hrAbsenceText,
  hrAbsenceTypeLabel,
  hrAbsenceUnitLabel,
  selectedHrAbsence,
} from '../../src/components/hr/HrAbsenceCopy.ts';

test('Absences exposes complete French and English journey labels', () => {
  const fr=getHrAbsenceCopy('FR'),en=getHrAbsenceCopy('EN');
  assert.equal(fr.header.primary,'Nouvelle demande');
  assert.equal(en.header.primary,'New request');
  assert.deepEqual(Object.keys(fr.status),Object.keys(en.status));
  assert.deepEqual(Object.keys(fr.selector),Object.keys(en.selector));
  assert.equal(en.selector.balances,'Reported balances');
  assert.equal(en.form.saveDraft,'Save draft');
  assert.equal(en.form.documentRequired,'Add the authorized document reference to send the request. The draft can still be saved.');
  assert.equal(fr.help.steps.length,5);
  assert.equal(en.help.steps.length,5);
  assert.equal(fr.help.recommendations.length,2);
  assert.equal(en.help.recommendations.length,2);
});

test('localized presentation preserves canonical status and unit values', () => {
  assert.equal(hrAbsenceStatusLabel('manager_approved','FR'),'Validée manager · RH en attente');
  assert.equal(hrAbsenceStatusLabel('manager_approved','EN'),'Manager approved · awaiting HR');
  assert.equal(hrAbsenceStatusLabel('future_state','EN'),'future_state');
  assert.equal(hrAbsenceUnitLabel('hour','FR'),'Heures');
  assert.equal(hrAbsenceUnitLabel('hour','EN'),'Hours');
  assert.equal(hrAbsenceUnitLabel('unknown','EN'),'Unit not provided');
  assert.equal(hrAbsenceText(null,'FR'),'Non renseigné');
  assert.equal(hrAbsenceText(null,'EN'),'Not provided');
});

test('known type references are localized and tenant-specific labels stay untouched', () => {
  assert.equal(hrAbsenceTypeLabel('sick_leave','FR'),'Maladie');
  assert.equal(hrAbsenceTypeLabel('sick_leave','EN'),'Sick leave');
  assert.equal(hrAbsenceTypeLabel('Formation sécurité atelier','FR'),'Formation sécurité atelier');
  assert.equal(hrAbsenceTypeLabel('Formation sécurité atelier','EN'),'Formation sécurité atelier');
});

test('decision and save failures keep their governed causes in both languages', () => {
  assert.match(hrAbsenceDecisionError('RH_ABSENCE_CANCEL_AUTHORITY_REQUIRED','FR'),/autorisation d’approbation Ressources/);
  assert.match(hrAbsenceDecisionError('RH_ABSENCE_CANCEL_AUTHORITY_REQUIRED','EN'),/Resources approval authority/);
  assert.match(hrAbsenceDecisionError('CONCURRENT_UPDATE','EN'),/Reload/);
  assert.match(hrAbsenceSaveError('CALENDAR_REQUIRED','FR'),/contrat daté, le calendrier/);
  assert.match(hrAbsenceSaveError('CALENDAR_REQUIRED','EN'),/dated contract, calendar/);
  assert.match(hrAbsenceSaveError('DOCUMENT_REQUIRED','EN'),/authorized document reference/);
});

test('page and canonical form consume the shared language without changing workflow commands', () => {
  const page=readFileSync(new URL('../../src/components/hr/HrAbsencesPage.tsx',import.meta.url),'utf8');
  const form=readFileSync(new URL('../../src/components/hr/HrCanonicalAbsenceForm.tsx',import.meta.url),'utf8');
  for(const source of [page,form]){
    assert.match(source,/useP6SelectorLanguage\(\)/);
    assert.match(source,/getHrAbsenceCopy\(language\)/);
  }
  const transport=readFileSync(new URL('../../src/lib/hr/resourceAbsenceAccess.ts',import.meta.url),'utf8');
  assert.match(page,/decideAbsence\(db,data.source/);
  assert.match(transport,/p6one_hr_decide_absence/);
  assert.match(page,/manager_approve/);
  assert.match(page,/hr_approve/);
  assert.match(form,/saveAbsence\(db,source/);
  assert.match(transport,/p6one_hr_save_absence/);
  assert.match(form,/status:mode/);
  assert.match(form,/submitValue="submitted"/);
  assert.match(form,/value="draft"/);
});

test('an exact absence detail survives F5 in consultation and preserves register filters',()=>{
  const page=readFileSync(new URL('../../src/components/hr/HrAbsencesPage.tsx',import.meta.url),'utf8');
  const form=readFileSync(new URL('../../src/components/hr/HrCanonicalAbsenceForm.tsx',import.meta.url),'utf8');
  const initial=new URLSearchParams('absence_view=approvals&absence_search=Test&resource=resource-a&absence_from=2026-11-01');
  const defaults={absence_request:''};
  const opened=new URLSearchParams(mergeWorkspaceQuery(initial,defaults,{absence_request:'request-a'}));
  assert.equal(opened.get('absence_request'),'request-a');
  assert.equal(mergeWorkspaceQuery(opened,defaults,{absence_request:''}),initial.toString());
  assert.match(page,/useSearchParams\(\).getAll\('absence_request'\)/);
  assert.match(page,/requestsView\?selectedHrAbsence\(rows,requestSelections\):null/);
  const row={id:'request-a'};
  assert.equal(selectedHrAbsence([row],opened.getAll('absence_request')),row);
  assert.equal(selectedHrAbsence([],opened.getAll('absence_request')),null);
  assert.equal(selectedHrAbsence([row,row],opened.getAll('absence_request')),null);
  opened.append('absence_request','request-b');
  assert.equal(selectedHrAbsence([row],opened.getAll('absence_request')),null);
  assert.match(page,/onView=\{\(\)=>setWorkspace\(\{absence_request:row.id\}\)\}/);
  assert.match(page,/request=\{selectedRequest\} consultation onClose=\{clearRequest\}/);
  assert.match(page,/onReset=\{\(\)=>setWorkspace\(filterDefaults\)\}/);
  assert.match(form,/const readonly=consultation\|\|\(source==='governed'\?[^\n]*:!cap.canWrite\)/);
  assert.match(page,/workspaceKey=JSON\.stringify\(\[orgId,tenant\.active\?\.id,account\]\)/);
  assert.match(page,/<HrAbsencesWorkspace key=\{workspaceKey\}/);
  assert.equal(getHrAbsenceCopy('EN').requestSelection.unavailable,'Absence request unavailable');
});

test('absence dates, quantities and authoritative decision transitions are displayed in FR and EN',()=>{
  const page=readFileSync(new URL('../../src/components/hr/HrAbsencesPage.tsx',import.meta.url),'utf8');
  const form=readFileSync(new URL('../../src/components/hr/HrCanonicalAbsenceForm.tsx',import.meta.url),'utf8');
  assert.equal(hrAbsenceDate('2026-11-14','FR'),'14/11/2026');
  assert.equal(hrAbsenceDate('2026-11-14','EN'),'2026/11/14');
  assert.equal(hrAbsenceDate('2026-11-14T12:34:56Z','EN',true),'2026/11/14 · 12:34');
  assert.equal(hrAbsenceDate('broken','EN',true),'Not provided');
  assert.equal(hrAbsenceAmount(0,'EN'),'0.00');
  assert.equal(hrAbsenceAmount(1.5,'FR'),'1,50');
  assert.equal(hrAbsenceAmount(1.5,'EN'),'1.50');
  assert.equal(hrAbsenceAmount(null,'EN'),'Not provided');
  assert.equal(getHrAbsenceCopy('FR').form.before,'État avant');
  assert.equal(getHrAbsenceCopy('EN').form.after,'New status');
  assert.equal(getHrAbsenceCopy('EN').audit.reopen,'Return to preparation');
  assert.match(page,/displayValue:r=>hrAbsenceDate\(r.start_date,language\)/);
  assert.match(page,/displayValue:r=>hrAbsenceAmount\(r.requested_amount,language\)/);
  assert.match(page,/hrAbsenceDate\(decision.row.start_date,language\)/);
  assert.match(page,/searchControl=\{\{value:workspace.absence_search,onChange:setRequestSearch,rowsAlreadyFiltered:true\}\}/);
  assert.match(form,/displayValue:row=>hrAbsenceDate\(row.created_at,language,true\)/);
  assert.match(form,/hrAbsenceStatusLabel\(row.previous_status,language\)/);
  assert.match(form,/hrAbsenceStatusLabel\(row.next_status,language\)/);
  assert.match(form,/contextKey="rh-absence-history" canCopy=\{false\} canExport=\{false\}/);
  assert.match(form,/hrAbsenceUnitLabel\(readonly\?request\?\.absence_unit:selectedType\?\.unit,language\)/);
});

test('mounted balance view shares a bilingual scope between KPI, canonical table, copy and export',()=>{
  const route=readFileSync(new URL('../../src/app/[orgId]/(protected)/rh/absences/page.tsx',import.meta.url),'utf8');
  const page=readFileSync(new URL('../../src/components/hr/HrAbsencesPage.tsx',import.meta.url),'utf8');
  assert.match(route,/export \{default\} from '@\/components\/hr\/HrAbsencesPage'/);
  const fr=getHrAbsenceCopy('FR'),en=getHrAbsenceCopy('EN');
  assert.deepEqual(Object.keys(fr.balanceScope),Object.keys(en.balanceScope));
  assert.equal(fr.balanceScope.search,'Rechercher un solde');
  assert.equal(en.balanceScope.invalidPeriod,'Invalid balance period');
  assert.match(en.help.steps[4][1],/export use the filtered rows/);
  assert.equal(p6ExportDisplayValue('2026-03-31',{kind:'date'},'fr'),'31/03/2026');
  assert.equal(p6ExportDisplayValue('2026-03-31',{kind:'date'},'en'),'2026/03/31');
  assert.equal(p6ExportDisplayValue(0,{kind:'number'},'en'),0);
  assert.match(page,/resourceAbsenceBalanceIndicators\(balanceScope\.rows\)/);
  assert.match(page,/totalCount=\{data.balances.length\}/);
  assert.match(page,/invalid-period'[\s\S]*P6CoverageNotice[\s\S]*rows=\{balanceScope.rows\} canCopy=\{cap.canExport\} canExport=\{cap.canExport\}/);
  assert.match(page,/searchControl=\{\{value:workspace.absence_balance_search,onChange:setBalanceSearch,rowsAlreadyFiltered:true\}\}/);
});

test('reported balances keep their own search after reload and leave the request status and query intact',()=>{
  const defaults={absence_view:'requests',absence_search:'',absence_status:'all',absence_balance_search:'',resource:'all',absence_from:'',absence_to:''};
  const register=new URLSearchParams('absence_view=approvals&absence_search=Test&absence_status=submitted&resource=resource-a');
  const balances=mergeWorkspaceQuery(register,defaults,{absence_view:'balances',absence_balance_search:'Élodie',absence_from:'2026-03-01'});
  const reloaded=readWorkspaceQuery(new URLSearchParams(balances),defaults);
  assert.equal(reloaded.absence_view,'balances');
  assert.equal(reloaded.absence_balance_search,'Élodie');
  assert.equal(reloaded.resource,'resource-a');
  assert.equal(reloaded.absence_from,'2026-03-01');
  const reset=mergeWorkspaceQuery(new URLSearchParams(balances),defaults,{absence_balance_search:'',resource:'all',absence_from:'',absence_to:''});
  assert.deepEqual(readWorkspaceQuery(new URLSearchParams(reset),defaults),{...defaults,absence_view:'balances',absence_search:'Test',absence_status:'submitted'});
});
