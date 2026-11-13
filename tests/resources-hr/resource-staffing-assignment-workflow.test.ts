import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync('src/components/hr/ResourceStaffingAssignments.tsx','utf8');

test('assignment workflow reads the need status and offers only actionable needs for the selected project',()=>{
 assert.match(source,/select\('id,title,project_id,staffing_status'\)/);
 assert.match(source,/n\.project_id===form\.project&&\(n\.id===row\?\.staffing_need_id\|\|\['open','partially_staffed'\]\.includes\(n\.staffing_status\)\)/);
});

test('changing project cannot retain a staffing need from another project',()=>{
 assert.match(source,/need:data\.needs\.some\(need=>need\.id===current\.need&&need\.project_id===e\.target\.value\)\?current\.need:''/);
 assert.match(source,/form\.need&&!data\.needs\.some\(need=>need\.id===form\.need&&need\.project_id===form\.project\) \? 'Le besoin lié n’appartient pas au projet sélectionné\.'/);
});

test('assignment writes remain tenant-scoped and concurrency guarded',()=>{
 assert.match(source,/eq\('organization_id',organizationId\)\.eq\('id',row\.id\)\.eq\('updated_at',row\.updated_at\)/);
 assert.match(source,/result\.data\?\.length!==1/);
});
