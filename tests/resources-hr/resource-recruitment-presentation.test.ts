import test from 'node:test';
import assert from 'node:assert/strict';
import {recruitmentAnalytics,recruitmentStageTone,type RecruitmentRecord} from '../../src/lib/hr/resourceRecruitment.ts';
test('pipeline/source counts conserve null, empty, historical and known dossiers without inventing a stage',()=>{
 const rows=[{stage:'new',source:'LinkedIn'},{stage:'selected',source:null},{stage:'historical',source:' '},{source:undefined},{stage:'resource_active',source:' LinkedIn '}].map((row,i)=>({...row,id:String(i),organization_id:'tenant',version:1,created_at:'2026-10-27'})) as RecruitmentRecord[];
 const result=recruitmentAnalytics(rows);
 assert.equal(result.pipeline.reduce((sum,row)=>sum+row.value,0),rows.length);
 assert.equal(result.sources.reduce((sum,row)=>sum+row.value,0),rows.length);
 assert.equal(result.sources.find(row=>row.name==='Non renseignée')?.value,3);
 assert.equal(result.sources.find(row=>row.name==='LinkedIn')?.value,2);
 assert.equal(result.pipeline.at(-1)?.value,2);
 assert.deepEqual(result.unknownStages,['historical','undefined']);
 assert.equal(result.pipeline[0].value,1);
});
test('the same semantic stage presentation is independent of the surface and never makes unknown positive',()=>{
 assert.equal(recruitmentStageTone('resource_active'),'success');assert.equal(recruitmentStageTone('approved'),'success');
 assert.equal(recruitmentStageTone('rejected'),'danger');assert.equal(recruitmentStageTone('reserve'),'warning');
 assert.equal(recruitmentStageTone('new'),'info');assert.equal(recruitmentStageTone(undefined),'neutral');assert.equal(recruitmentStageTone('unrecognized'),'neutral');
});
