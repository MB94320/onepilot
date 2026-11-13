import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceCalendar,resourceContractAt} from '../../src/lib/projects/resourceWorkloadEngine.ts';
import {resourceRateFraction} from '../../src/lib/hr/resourceContracts.ts';
import {resourceSkillMeans} from '../../src/lib/hr/resourceSkills.ts';
test('calendar uses canonical site/default/creation priority and site country',()=>{
 const base={site_id:'site',country_code:'US',is_active:true,is_default:false};
 const calendars=[{...base,id:'old',created_at:'2026-01-01'},{...base,id:'new-default',is_default:true,created_at:'2026-02-01'}];
 assert.equal(resourceCalendar({id:'p',site_id:'site'},calendars)?.id,'new-default');
 assert.equal(resourceCalendar({id:'p',site:{country_code:'fr'},country_code:'US'},[{...base,id:'FR',site_id:null,country_code:'FR'}])?.id,'FR');
});
test('cost source uses contract at activity date and missing rate is not zero',()=>{
 const contracts=[{employee_id:'p',status:'active',start_date:'2026-01-01',end_date:'2026-06-30',loaded_hourly_cost:40},{employee_id:'p',status:'active',start_date:'2026-07-01',loaded_hourly_cost:55}];
 assert.equal(resourceContractAt({id:'p'},'2026-03-01',contracts)?.loaded_hourly_cost,40);
 assert.equal(resourceContractAt({id:'p'},'2026-10-01',contracts)?.loaded_hourly_cost,55);
 assert.equal(resourceRateFraction(''),null);assert.equal(resourceRateFraction('0'),0);assert.equal(resourceRateFraction('12,5'),0.125);
});
test('skill means do not invent missing or expired assessments',()=>{
 const rows=[{family:'Delivery',current_level:0},{family:'Delivery',current_level:4},{family:'Delivery',current_level:null},{family:'Delivery',current_level:4,validation_status:'expired'}];
 assert.deepEqual(resourceSkillMeans(rows,'family'),[{module:'Delivery',niveau:2}]);
});
