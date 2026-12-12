import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hrOverviewAlertFindings,hrOverviewAlertResourceHref} from '../../src/lib/hr/hrOverviewAlerts.ts';

const id='10000000-0000-4000-8000-000000000001';
const row={id,full_name:'Ressource synthétique',employee_number:'EMP-QA-001'};

test('HR overview reports each explicit deficiency once and opens the exact source record',()=>{
 const alerts=hrOverviewAlertFindings([{
  ...row,site_name:null,department_name:null,contract_type_name:'  ',manager_name:null,
  professional_email:'qa@example.test',professional_phone:null,work_schedule_name:null,
 }]);
 assert.deepEqual(alerts.map(alert=>alert.kind),['attachment','contract','manager','contact','work-schedule']);
 assert.equal(new Set(alerts.map(alert=>alert.id)).size,alerts.length);
 assert.ok(alerts.every(alert=>alert.employeeName===row.full_name));
 assert.equal(hrOverviewAlertResourceHref('nexa-conseil',alerts[0].employeeId),`/nexa-conseil/rh/ressources?resource=${id}`);
});

test('HR overview omits unknown fields and accepts the recorded fallback for site and service',()=>{
 assert.deepEqual(hrOverviewAlertFindings([row]),[]);
 assert.deepEqual(hrOverviewAlertFindings([{
  ...row,site_name:null,site_free_text:'Site de recette',department_name:null,department_free_text:'Service de recette',
 }]),[]);
 assert.deepEqual(hrOverviewAlertFindings([{...row,id:'foreign-or-invalid',site_name:null}]),[]);
 assert.equal(hrOverviewAlertResourceHref('nexa-conseil','arbitrary'),null);
 assert.equal(hrOverviewAlertResourceHref('',id),null);
});

test('HR overview presents an authorised employee reference when the display name is absent',()=>{
 const [alert]=hrOverviewAlertFindings([{...row,full_name:' ',work_schedule_name:null}]);
 assert.equal(alert.employeeName,row.employee_number);
 assert.equal(alert.kind,'work-schedule');
});
