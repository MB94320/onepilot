import assert from 'node:assert/strict';
import {test} from 'node:test';
import {assistantProjectDirectoryFacts,assistantProjectFacts,assistantProjectReference,assistantRequestedProject} from '../../src/lib/business/assistantProjectFacts.ts';

const target={id:'synthetic-project',code:'PRJ-2026-000003'};
const detail={projectRecordsV1:true,people:[{name:'Private'}],versions:[{draft:'Private'}],actions:[{id:'a'}],currentSnapshot:{
 project:{...target,name:'Projet synthétique',sourceId:'private'},tasks:[],risks:[{id:'r'}],
}};

test('the facts projection allows only explicit project metadata and counts from the canonical snapshot',()=>{
 const facts=assistantProjectFacts(detail,target,true);
 assert.deepEqual(facts,{projectId:target.id,code:target.code,name:'Projet synthétique',startDate:null,endDate:null,tasks:0,risks:1,actions:1,qualityReadable:true,coverage:"dossier"});
 assert.ok(!JSON.stringify(facts).includes('Private'));
 assert.throws(()=>assistantProjectFacts(detail,{...target,id:'unrelated'},true),/INCOMPATIBLE/);
});

test('the facts projection keeps missing counts and restricted quality distinct from a real zero',()=>{
 const facts=assistantProjectFacts({...detail,actions:undefined,currentSnapshot:{...detail.currentSnapshot,tasks:undefined}},target,true);
 assert.equal(facts.tasks,null);
 assert.equal(facts.actions,null);
 assert.equal(facts.risks,1);
 assert.equal(assistantProjectFacts(detail,target,false).risks,null);
 assert.equal(assistantProjectFacts(detail,target,false).actions,null);
 assert.equal(assistantProjectReference(' PRJ-2026-000003 '),target.code);
 assert.equal(assistantProjectReference('/other'),null);
});

test('a readable directory entry preserves identity and dates while detailed counters stay unknown',()=>{
 const facts=assistantProjectDirectoryFacts({...target,name:'Projet synthétique',start_date:'2026-11-01',end_date:null},true);
 assert.deepEqual(facts,{projectId:target.id,code:target.code,name:'Projet synthétique',startDate:'2026-11-01',endDate:null,tasks:null,risks:null,actions:null,qualityReadable:true,coverage:'directory'});
});

test('the confirmed project reference survives reload without authorizing another draft',()=>{
 assert.equal(assistantRequestedProject('open',target.code,target.code),target.code);
 assert.equal(assistantRequestedProject('',target.code,target.code),null);
 assert.equal(assistantRequestedProject('open',target.code,'PRJ-OTHER'),null);
 assert.equal(assistantRequestedProject('open','/other','/other'),null);
});
