import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {staffingAssignmentPeriodIssue} from '../../src/lib/hr/resourceStaffing.ts';
import {staffingAssignmentCopy,staffingAssignmentError} from '../../src/lib/hr/staffingAssignmentCopy.ts';

const source=readFileSync('src/components/hr/ResourceStaffingAssignments.tsx','utf8');

test('assignment workflow reads the need status and offers only actionable needs for the selected project',()=>{
 assert.match(source,/select\('id,title,project_id,staffing_status,start_date,end_date'\)/);
 assert.match(source,/n\.project_id===form\.project&&\(n\.id===row\?\.staffing_need_id\|\|\['open','partially_staffed'\]\.includes\(n\.staffing_status\)\)/);
});

test('a linked need provides initial dates and a saved assignment reopens its authorized detail',()=>{
 assert.match(source,/need\.id===initialNeedId&&need\.project_id===initialProjectId/);
 assert.match(source,/start:row\?\.start_date\?\?initialNeed\?\.start_date/);
 assert.match(source,/end:row\?\.end_date\?\?initialNeed\?\.end_date/);
 assert.match(source,/await onSaved\(result\.data\[0\]\.id\)/);
 assert.match(source,/!refreshed\.isError&&refreshed\.data\?\.rows\.find\(row=>row\.id===id\)/);
 assert.match(source,/readOnly&&<div[^\n]+detailCapacityHref&&<Link href=\{detailCapacityHref\}/);
});

test('changing project cannot retain a staffing need from another project',()=>{
 assert.match(source,/need:data\.needs\.some\(need=>need\.id===current\.need&&need\.project_id===e\.target\.value\)\?current\.need:''/);
 assert.match(source,/form\.need&&!data\.needs\.some\(need=>need\.id===form\.need&&need\.project_id===form\.project\) \? copy\.wrongProject/);
});

test('linked staffing need validates inclusive bounds and status before the existing write',()=>{
 const need={start_date:'2026-11-02',end_date:'2026-12-15',staffing_status:'open'};
 assert.equal(staffingAssignmentPeriodIssue('2026-11-02','2026-12-15','planned',need),undefined);
 assert.equal(staffingAssignmentPeriodIssue('2026-11-01','2026-12-15','planned',need),'needPeriodMismatch');
 assert.equal(staffingAssignmentPeriodIssue('2026-11-02','2026-12-16','planned',need),'needPeriodMismatch');
 assert.equal(staffingAssignmentPeriodIssue('2026-11-09','2026-12-01','active',{...need,staffing_status:'closed'}),'needNotOngoing');
 assert.equal(staffingAssignmentPeriodIssue('2026-11-09','2026-12-01','completed',{...need,staffing_status:'closed'}),undefined);
 assert.equal(staffingAssignmentPeriodIssue('2026-11-02','2026-12-15','confirmed',{...need,staffing_status:'staffed'}),undefined);
 assert.equal(staffingAssignmentPeriodIssue('2026-02-30','2026-12-15','planned'),'dates');
 assert.equal(staffingAssignmentPeriodIssue('2026-12-16','2026-11-01','planned'),'dates');
 assert.equal(staffingAssignmentPeriodIssue('2026-11-01','2050-01-01','planned'),'dates');
 assert.match(source,/staffingAssignmentPeriodIssue\(form\.start,form\.end,form\.status,linkedNeed\)/);
 assert.match(source,/periodIssue \? copy\[periodIssue\]/);
 assert.match(source,/if\(readOnly\|\|saving\|\|!dirty\|\|validationIssue\)return/);
 assert.match(source,/start:linkedNeed\.start_date,end:linkedNeed\.end_date/);
 assert.match(source,/resetKey=\{dateReset\}/);
 assert.match(source,/onClick=\{applyNeedDates\}/);
});

test('a newly changed need refreshes the references and reports the business reason in both languages',()=>{
 for(const locale of ['FR','EN']){
  const copy=staffingAssignmentCopy(locale);
  assert.equal(staffingAssignmentError(copy,{message:'RH_ASSIGNMENT_NEED_PERIOD_DENIED',code:'42501'}),copy.errors.RH_ASSIGNMENT_NEED_PERIOD_DENIED);
  assert.notEqual(copy.errors.RH_ASSIGNMENT_NEED_PERIOD_DENIED,copy.denied);
 }
 assert.match(source,/result\.error\.message==='RH_ASSIGNMENT_NEED_PERIOD_DENIED'\)onNeedConflict\(\)/);
 assert.match(source,/onNeedConflict=\{\(\)=>void query\.refetch\(\)\}/);
 assert.match(source,/canKeepCreateForm=capabilities\.canWrite&&Boolean\(data&&scopeAvailable&&scopedProjectAvailable\)/);
 assert.match(source,/activeSelection!==null\|\|canKeepCreateForm/);
 assert.match(source,/scopeIssue=\{activeSelection===null&&!canCreateInScope\?createDisabledReason:undefined\}/);
 assert.match(source,/validationIssue = scopeIssue \?\?/);
});

test('assignment writes remain tenant-scoped and concurrency guarded',()=>{
 assert.match(source,/eq\('organization_id',organizationId\)\.eq\('id',row\.id\)\.eq\('updated_at',row\.updated_at\)/);
 assert.match(source,/result\.data\?\.length!==1/);
});

test('assignment detail returns to a linked need only when that need is visible in the same project',()=>{
 assert.match(source,/needForAssignment=\(row:Assignment\)=>visibleStaffingNeed\(data\?\.needs\?\?\[\],staffingRecordId\(row\.staffing_need_id\),staffingRecordId\(row\.project_id\)\)/);
 assert.match(source,/detailNeedHref=detailNeed\?staffingNeedHref\(orgId,detailNeed,'needs',params\):null/);
 assert.match(source,/readOnly&&<div[^>]+>\{detailNeedHref&&<Link href=\{detailNeedHref\}/);
 assert.match(source,/r\.staffing_need_id\?needForAssignment\(r\)\?\.title\?\?copy\.needUnavailable:copy\.unlinked/);
});

test('assignment copy preserves canonical status and error codes in both languages',()=>{
 const fr=staffingAssignmentCopy('FR'),en=staffingAssignmentCopy('EN');
 assert.equal(staffingAssignmentCopy('ES'),fr);
 assert.deepEqual(Object.keys(fr.statuses),Object.keys(en.statuses));
 assert.equal(fr.statuses.confirmed,'Confirmée');
 assert.equal(en.statuses.confirmed,'Confirmed');
 assert.equal(staffingAssignmentError(en,{message:'RH_ASSIGNMENT_OUTSIDE_CONTRACT'}),en.errors.RH_ASSIGNMENT_OUTSIDE_CONTRACT);
 assert.equal(staffingAssignmentError(en,{message:'__proto__',code:'23505'}),en.duplicate);
 assert.equal(staffingAssignmentError(fr,{message:'internal',code:'42501'}),fr.denied);
 assert.equal(staffingAssignmentError(en,{message:'internal'}),en.saveFailed);
 assert.match(source,/formatP6Date\(r\.start_date,\{locale\}\)/);
 assert.match(source,/formatP6Number\(p6MeasuredNumber\(r\.planned_hours\),\{precision:2,locale\}\)/);
});
