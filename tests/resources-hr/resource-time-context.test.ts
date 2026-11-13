import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceTimeAssignmentApplicable,resourceTimeProjectClosed,resourceTimeWeekContext,resourceTimeProjectSelection} from '../../src/lib/hr/resourceTimeProjects.ts';
test('weekly context spans prior/next/year boundaries, rejects malformed dates and keeps explicit IDs',()=>{
 assert.equal(resourceTimeWeekContext('2027-01-01','fallback'),'2026-12-28');
 assert.equal(resourceTimeWeekContext('2026-12-27','fallback'),'2026-12-21');
 assert.equal(resourceTimeWeekContext('2027-01-04','fallback'),'2027-01-04');
 assert.equal(resourceTimeWeekContext('2026-02-30','fallback'),'fallback');
 assert.equal(resourceTimeWeekContext('invalid','fallback'),'fallback');
 const p={id:'p',code:'P',name:'Projet'},ic={id:null,code:'INTERCONTRACT',name:'Intercontrat'};
 assert.equal(resourceTimeProjectSelection([ic,p],'p'),p);
 assert.equal(resourceTimeProjectSelection([ic],'p'),undefined);
 assert.equal(resourceTimeProjectSelection([p,ic],'activity:intercontract'),ic);
});
test('dated assignment context never derives authority from other people, projects or cancelled assignments',()=>{
 const rows=[{employee_id:'self',project_id:'p',assignment_status:'active',start_date:'2026-12-28',end_date:'2027-01-03'}];
 assert.equal(resourceTimeAssignmentApplicable(rows,'self','p','2026-12-28'),true);
 assert.equal(resourceTimeAssignmentApplicable(rows,'self','p','2027-01-03'),true);
 assert.equal(resourceTimeAssignmentApplicable(rows,'self','p','2027-01-04'),false);
 assert.equal(resourceTimeAssignmentApplicable(rows,'other','p','2026-12-28'),false);
 assert.equal(resourceTimeAssignmentApplicable(rows,'self','other','2026-12-28'),false);
 assert.equal(resourceTimeAssignmentApplicable([{...rows[0],assignment_status:'cancelled'}],'self','p','2026-12-28'),false);
});
test('closed selection remains identifiable and cannot be confused with outside-project work',()=>{
 assert.equal(resourceTimeProjectClosed({id:'p',code:'P',name:'Projet',status:'closed'}),true);
 assert.equal(resourceTimeProjectClosed({id:'p',code:'P',name:'Projet',status:'draft'}),false);
 assert.equal(resourceTimeProjectClosed(undefined),false);
});
