import {test} from 'node:test';
import assert from 'node:assert/strict';
import {optionalTimeRows} from '../../src/lib/hr/resourceTimeRead.ts';

test('an empty contextual source is known while missing, denied and truncated data are unavailable',()=>{
 assert.deepEqual(optionalTimeRows('Contrats',{data:[],error:null}),{available:true,rows:[],notice:null});
 const denied=optionalTimeRows('Contrats',{data:[{id:'partial'}],error:{code:'42501',message:'private data'}});
 assert.equal(denied.available,false);
 assert.deepEqual(denied.rows,[]);
 assert.match(denied.notice??'',/Lecture refusée/);
 assert.doesNotMatch(denied.notice??'',/private data/);
 assert.equal(optionalTimeRows('Contrats',{data:Array.from({length:1000},()=>({})),error:null}).available,false);
 assert.equal(optionalTimeRows('Contrats',{data:null,error:null}).available,false);
});
