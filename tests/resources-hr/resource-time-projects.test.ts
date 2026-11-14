import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readTimeProjectDetail,resourceTimeProjectChoices,resourceTimeProjectSelection,resourceTimeProjectSourceHref} from '../../src/lib/hr/resourceTimeProjects.ts';

test('time choices retain every RLS-visible canonical project, prioritizing applicable assignments only',()=>{
 const projects=[{id:'a',code:'A',name:'Projet A'},{id:'b',code:'B',name:'Projet B'},{id:'c',code:'C',name:'Projet C'}];
 const assignments=[{employee_id:'self',project_id:'b',assignment_status:'active',start_date:'2026-10-01',end_date:'2026-10-31'},{employee_id:'other',project_id:'c',assignment_status:'active'}];
 assert.deepEqual(resourceTimeProjectChoices(projects,assignments,'self','2026-10-19','2026-10-25').map(row=>row.id),['b','a','c',null]);
 assert.deepEqual(resourceTimeProjectChoices(projects,assignments,'self','2026-11-02','2026-11-08').map(row=>row.id),['a','b','c',null]);
 assert.deepEqual(resourceTimeProjectChoices([],assignments,'self','2026-10-19','2026-10-25').map(row=>row.code),['INTERCONTRACT']);
});

test('project identity is never synthesized from labels or leaked from assignment IDs',()=>{
 const rows=resourceTimeProjectChoices([{id:'a',code:'SAME',name:'Same'},{id:'b',code:'SAME',name:'Same'},{id:'a',code:'DUPLICATE',name:'Duplicate'},{id:null,code:'legacy',name:'Legacy'}],[{employee_id:'self',project_id:'foreign',assignment_status:'active'}],'self','2026-10-19','2026-10-25');
 assert.deepEqual(rows.map(row=>row.id),['a','b',null]);
});
test('an explicit project survives reordered week choices; a no-longer-visible ID never selects another project',()=>{
 const a={id:'a',code:'A',name:'Project A'},b={id:'b',code:'B',name:'Project B'},outside={id:null,code:'INTERCONTRACT',name:'Intercontrat'};
 assert.equal(resourceTimeProjectSelection([a,b,outside],''),a);
 assert.equal(resourceTimeProjectSelection([b,a,outside],'a'),a);
 assert.equal(resourceTimeProjectSelection([b,outside],'a'),undefined);
 assert.equal(resourceTimeProjectSelection([b,a,outside],'activity:intercontract'),outside);
});

test('a Time entry links only to the exact visible project in its organization',()=>{
 const atlas='c2900000-0000-4000-8000-000000000001';
 const other='c2900000-0000-4000-8000-000000000002';
 const visible={id:atlas,code:'ATLAS',name:'Atlas'};
 const entry={organization_id:'org-1',canonical_project_id:atlas};
 assert.equal(resourceTimeProjectSourceHref('asteria-industries','org-1',entry,[visible]),`/asteria-industries/projects/${atlas}`);
 assert.equal(resourceTimeProjectSourceHref('asteria-industries','org-1',entry,[{...visible,id:other}]),null);
 assert.equal(resourceTimeProjectSourceHref('asteria-industries','org-2',entry,[visible]),null);
 assert.equal(resourceTimeProjectSourceHref('asteria-industries','org-1',{...entry,canonical_project_id:null},[visible]),null);
 assert.equal(resourceTimeProjectSourceHref('asteria-industries','org-1',{...entry,canonical_project_id:'ATLAS'},[visible]),null);
});

test('register detail resolves one exact visible group and never substitutes a project with the same name',()=>{
 const first={id:'summary-project:one',name:'Atlas'};
 const other={id:'summary-project:two',name:'Atlas'};
 const intercontract={id:'summary-activity:intercontract',name:'Intercontract'};
 const rows=[first,other,intercontract];
 assert.equal(readTimeProjectDetail(rows,[other.id]),other);
 assert.equal(readTimeProjectDetail(rows,[intercontract.id]),intercontract);
 for(const request of [[],[''],['two'],['summary-project:elsewhere'],[first.id,other.id],[first.id,first.id]]){
  assert.equal(readTimeProjectDetail(rows,request),null);
 }
 assert.equal(readTimeProjectDetail([other],[first.id]),null);
 assert.equal(readTimeProjectDetail([first,{...first}],[first.id]),null);
});
