import test from 'node:test';import assert from 'node:assert/strict';
import {ResourceProjectionIncomplete,resourceProjectWorkloadScope} from '../../src/lib/hr/resourceProjectWorkloadScope.ts';
const input={projectIds:['A'],startDate:'2026-10-19',endDate:'2026-10-25',measurementDate:'2026-10-27',people:[{id:'a'},{id:'b'},{id:'c'}],sources:{contracts:[],absences:[],schedules:[],calendars:[],holidays:[]},assignments:[{employee_id:'a',project_id:'A',assignment_status:'active',start_date:'2026-10-19',end_date:'2026-10-25',planned_hours:2},{employee_id:'a',project_id:'B',assignment_status:'active',start_date:'2026-10-19',end_date:'2026-10-25',planned_hours:3},{employee_id:'b',project_id:'B',assignment_status:'active',start_date:'2026-10-19',end_date:'2026-10-25',planned_hours:5}],timeEntries:[{employee_id:'c',project_id:'A',entry_date:'2026-10-20',hours:1,status:'manager_approved'},{employee_id:'b',project_id:'B',entry_date:'2026-10-20',hours:9,status:'manager_approved'},{employee_id:'b',project_id:'A',entry_date:'2026-10-28',hours:9,status:'manager_approved'},{employee_id:'b',project_id:'A',entry_date:'2026-10-20',hours:9,status:'draft'}],taskPlans:{available:true,reason:null,rows:[]}};
test('Project scope limits population and actual while retaining all commitments for availability',()=>{const r=resourceProjectWorkloadScope(input);assert.deepEqual(r.people.map(p=>p.id),['a','c']);assert.equal(r.entries.length,1);assert.equal(r.entries[0].hours,1);assert.equal(r.selectedAssignments.length,1);assert.equal(r.commitments.length,3);});
test('multi-project and empty scopes never import unrelated people or a fabricated population',()=>{assert.equal(resourceProjectWorkloadScope({...input,projectIds:['A','B']}).people.length,3);const r=resourceProjectWorkloadScope({...input,projectIds:[]});assert.deepEqual(r.people,[]);assert.deepEqual(r.entries,[]);assert.deepEqual(r.selectedAssignments,[]);assert.equal(r.commitments.length,3);});

test('unresolved or ambiguous scoped resources never become an empty or smaller result',()=>{
 assert.throws(()=>resourceProjectWorkloadScope({...input,people:[{id:'a'},{id:'b'}]}),ResourceProjectionIncomplete);
 assert.throws(()=>resourceProjectWorkloadScope({...input,people:[...input.people,{id:'a'}]}),ResourceProjectionIncomplete);
 assert.deepEqual(resourceProjectWorkloadScope(input).people.map(person=>person.id),['a','c']);
});


test('an explicit authorized employee scope preserves their commitments without aggregating hidden coworkers',()=>{
 const partial={...input,people:[{id:'a'}]};
 assert.throws(()=>resourceProjectWorkloadScope(partial),ResourceProjectionIncomplete);
 const scoped=resourceProjectWorkloadScope({...partial,employeeId:'a'});
 assert.deepEqual(scoped.people,[{id:'a'}]);
 assert.deepEqual(scoped.entries,[]);
 assert.equal(scoped.selectedAssignments.length,1);
 assert.equal(scoped.commitments.length,2);
 assert.throws(()=>resourceProjectWorkloadScope({...partial,employeeId:'c'}),ResourceProjectionIncomplete);
});
