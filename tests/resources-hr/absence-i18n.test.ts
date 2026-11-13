import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import {
  getHrAbsenceCopy,
  hrAbsenceDecisionError,
  hrAbsenceSaveError,
  hrAbsenceStatusLabel,
  hrAbsenceText,
  hrAbsenceTypeLabel,
  hrAbsenceUnitLabel,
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
  assert.match(page,/p6one_hr_decide_absence/);
  assert.match(page,/manager_approve/);
  assert.match(page,/hr_approve/);
  assert.match(form,/p6one_hr_save_absence/);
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
  assert.match(page,/rows\.find\(row=>row.id===workspace\.absence_request\)/);
  assert.match(page,/onView=\{\(\)=>setWorkspace\(\{absence_request:row.id\}\)\}/);
  assert.match(page,/request=\{selectedRequest\} consultation onClose=\{clearRequest\}/);
  assert.match(page,/onReset=\{\(\)=>setWorkspace\(filterDefaults\)\}/);
  assert.match(form,/const readonly=consultation\|\|!cap.canWrite/);
  assert.equal(getHrAbsenceCopy('EN').requestSelection.unavailable,'Absence request unavailable');
});
