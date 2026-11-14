import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {staffingAllocationPercent,staffingAssignmentAuthorityIssue,staffingAssignmentPeriodIssue,staffingAssignmentReceiptHref,staffingAssignmentValidationRequired,staffingAssignmentWriteMatches} from '../../src/lib/hr/resourceStaffing.ts';
import {staffingAssignmentTimeHref,staffingNeedHref,staffingTimeContext} from '../../src/lib/hr/staffingRecordNavigation.ts';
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
 assert.match(source,/await onSaved\(result\.data\[0\]\)/);
 assert.match(source,/!refreshed\.isError&&refreshed\.data\?\.rows\.find\(row=>row\.id===id\)/);
 assert.match(source,/readOnly&&<div[^\n]+detailCapacityHref&&<Link href=\{detailCapacityHref\}/);
});

test('a saved assignment outside the original dates resumes the linked need and exact Time perimeter',()=>{
 const org='nexa-conseil';
 const need={id:'11111111-1111-4111-8111-111111111111',project_id:'22222222-2222-4222-8222-222222222222'};
 const employee='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444';
 const receipt={id,employee_id:employee,project_id:need.project_id,staffing_need_id:need.id,start_date:'2026-12-03',end_date:'2026-12-08'};
 const base='https://onepilot.invalid';
 const previous=staffingNeedHref(org,need,'assignments',new URLSearchParams({
  charge_period:'custom',charge_from:'2026-11-02',charge_to:'2026-11-06',charge_scale:'week',charge_search:'Projet',charge_status:'active',charge_client:'older-client',charge_site:'older-site',charge_department:'older-department',capacityAssignmentId:id,
 }));
 assert.ok(previous);
 const origin=new URL(previous,base);
 const href=staffingAssignmentReceiptHref(org,receipt,origin.searchParams);
 assert.ok(href);
 const exact=new URL(href,base);
 assert.equal(exact.pathname,'/nexa-conseil/rh/charge');
 assert.equal(exact.searchParams.get('staffingNeedScope'),need.id);
 assert.equal(exact.searchParams.get('projectId'),need.project_id);
 assert.equal(exact.searchParams.get('charge_resource'),employee);
 assert.equal(exact.searchParams.get('charge_from'),receipt.start_date);
 assert.equal(exact.searchParams.get('charge_to'),receipt.end_date);
 for(const key of ['charge_search','charge_status','charge_client','charge_site','charge_department']){
  assert.equal(exact.searchParams.has(key),false);
 }
 assert.equal(exact.searchParams.get('charge_scale'),'week');
 assert.equal(exact.searchParams.get('staffingAssignmentId'),id);
 assert.equal(exact.searchParams.has('capacityAssignmentId'),false);
 const timeHref=staffingAssignmentTimeHref(org,receipt,exact.searchParams);
 assert.ok(timeHref);
 const time=new URL(timeHref,base);
 const filters=Object.fromEntries(time.searchParams) as Parameters<typeof staffingTimeContext>[1];
 assert.equal(staffingTimeContext(org,filters,[],time.searchParams),null);
 const verified=staffingTimeContext(org,filters,[{...receipt,assignment_status:'planned'}],time.searchParams);
 assert.ok(verified);
 assert.deepEqual(Object.fromEntries(new URL(verified.returnHref,base).searchParams),Object.fromEntries(exact.searchParams));
 assert.equal(staffingAssignmentReceiptHref(org,{...receipt,id:'invalid'},origin.searchParams),null);
 assert.equal(staffingAssignmentReceiptHref(org,{...receipt,project_id:''},origin.searchParams),null);
 assert.equal(staffingAssignmentReceiptHref(org,{...receipt,staffing_need_id:'invalid'},origin.searchParams),null);
 assert.equal(staffingAssignmentReceiptHref(org,{...receipt,end_date:'2026-12-02'},origin.searchParams),null);
 const unlinked=staffingAssignmentReceiptHref(org,{...receipt,staffing_need_id:null},origin.searchParams);
 assert.ok(unlinked);
 assert.equal(new URL(unlinked,base).searchParams.has('staffingNeedScope'),false);
 const dayScale=new URLSearchParams('charge_scale=day');
 const multiyear=staffingAssignmentReceiptHref(org,{...receipt,end_date:'2028-12-03'},dayScale);
 assert.ok(multiyear);
 assert.equal(new URL(multiyear,base).searchParams.get('charge_scale'),'week');
 const beyondAnalysis=staffingAssignmentReceiptHref(org,{...receipt,end_date:'2030-12-03'},dayScale);
 assert.ok(beyondAnalysis);
 const broad=new URL(beyondAnalysis,base).searchParams;
 assert.equal(broad.get('staffingAssignmentId'),id);
 assert.equal(broad.get('charge_resource'),employee);
 assert.equal(broad.has('charge_period'),false);
 assert.match(source,/href:persisted\?null:staffingAssignmentReceiptHref\(orgId,confirmed,params\)/);
 assert.match(source,/result\.data\?\.length!==1\|\|result\.data\[0\]\.id!==id/);
});

test('retrying an uncertain creation keeps the attempt ID and confirms only the same scoped write',()=>{
 const values={organization_id:'org',employee_id:'employee',project_id:'project',staffing_need_id:null,
  function_id:'role',start_date:'2026-11-02',end_date:'2026-11-06',planned_hours:30,
  allocation_percent:.8,assignment_status:'planned',assignment_reason:'Delivery'};
 assert.equal(staffingAssignmentWriteMatches(values,{...values}),true);
 for(const [field,different] of Object.entries(values)){
  const other=typeof different==='number'?different+.01:'different';
  assert.equal(staffingAssignmentWriteMatches(values,{...values,[field]:other}),false,field);
 }
 assert.match(source,/id=row\?\.id\?\?previous\?\.id\?\?crypto\.randomUUID\(\)/);
 assert.match(source,/if\(previous\)\{[\s\S]+existing\.error\)\{setError\(copy\.resultUncertain\);return;\}/);
 assert.match(source,/\.eq\('organization_id',organizationId\)\.eq\('id',previous\.id\)\.maybeSingle\(\)/);
 assert.match(source,/returned\.id!==previous\.id\|\|!staffingAssignmentWriteMatches\(previous\.values,returned\)/);
 assert.match(source,/if\(!row\)unconfirmedCreate\.current=\{id,values:payload\}/);
 assert.match(source,/insert\(\{\.\.\.payload,id\}\)/);
 assert.match(source,/!row&&\(result\.status===0\|\|result\.status>=500\)/);
 assert.match(source,/staffingAssignmentError\(copy,result\.error\)/);
 assert.doesNotMatch(source,/\.upsert\(/);
 for(const language of ['FR','EN']){
  const copy=staffingAssignmentCopy(language);
  assert.notEqual(copy.resultUncertain,copy.restoreAttempt);
 }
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
 assert.match(source,/if\(readOnly\|\|pending\.current\|\|!dirty\|\|validationIssue\)return/);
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
 assert.match(source,/scopeIssue=\{candidateForm&&!candidateReady\?[^}]+:activeSelection===null&&!canCreateInScope\?createDisabledReason:undefined\}/);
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

test('assignment approval preflights server-decidable states and keeps ordinary WRITE available',()=>{
 const writer={canWrite:true,canValidate:false},validator={canWrite:true,canValidate:true},unknown={canWrite:true};
 for(const status of ['confirmed','active']){
  assert.equal(staffingAssignmentValidationRequired(status,0),true);
  assert.equal(staffingAssignmentAuthorityIssue(status,40,writer),'validationRequired');
  assert.equal(staffingAssignmentAuthorityIssue(status,40,unknown),'validationUnavailable');
  assert.equal(staffingAssignmentAuthorityIssue(status,40,validator),undefined);
 }
 for(const status of ['proposed','planned']){
  for(const percent of [0,25.25,100]){
   assert.equal(staffingAssignmentAuthorityIssue(status,percent,writer),undefined);
   assert.equal(staffingAssignmentAuthorityIssue(status,percent,unknown),undefined);
  }
  assert.equal(staffingAssignmentAuthorityIssue(status,100.01,writer),'validationRequired');
  assert.equal(staffingAssignmentAuthorityIssue(status,100.01,unknown),'validationUnavailable');
  assert.equal(staffingAssignmentAuthorityIssue(status,100.01,validator),undefined);
 }
 for(const status of ['completed','cancelled']){
  assert.equal(staffingAssignmentAuthorityIssue(status,120,writer),undefined);
 }
 assert.equal(staffingAssignmentAuthorityIssue('planned',20,{}),'writeRequired');
 assert.equal(staffingAssignmentAuthorityIssue('planned',20,{canWrite:false,canValidate:true}),'writeRequired');
 assert.equal(staffingAllocationPercent(1.00001),100);
});

test('the mounted assignment form blocks unauthorized saves and explains the reason in both locales',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/rh/charge/page.tsx','utf8');
 const contract=readFileSync('supabase/migrations/20261023023126_p6one_resources_hr_staffing_boundary.sql','utf8');
 assert.match(route,/activeTab==='assignments'&&<ResourceStaffingAssignments/);
 assert.match(contract,/approval_needed:=peak>1 OR NEW.assignment_status IN\('confirmed','active'\);/);
 assert.match(contract,/resources','VALIDATE'\) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_STAFFING_VALIDATION_REQUIRED'/);
 assert.match(source,/staffingAssignmentAuthorityIssue\(form.status,staffingAllocationPercent\(Number\(form.percent\)\/100\),capabilities\)/);
 assert.match(source,/authorityIssue \? copy\[authorityIssue\]/);
 assert.match(source,/if\(readOnly\|\|pending\.current\|\|!dirty\|\|validationIssue\)return;\s*pending\.current=true;setSaving\(true\)/);
 assert.match(source,/!readOnly&&authorityIssue&&<p role="status"[^>]*>\{copy\[authorityIssue\]\}/);
 for(const locale of ['FR','EN']){
  const copy=staffingAssignmentCopy(locale);
  assert.ok(copy.validationRequired.includes('100'));
  assert.notEqual(copy.validationRequired,copy.validationUnavailable);
 }
});
