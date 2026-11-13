import test from 'node:test';
import assert from 'node:assert/strict';
import {projectResourceSourceState} from '../../src/lib/projects/projectResourceSourceState.ts';
const base={selected:true,loading:false,failed:false,available:true};
test('A source failure never becomes an empty dataset or a ready chart',()=>{
 for(const patch of [{failed:true},{warning:'RESOURCE_SOURCE_UNAVAILABLE'},{available:false}])assert.equal(projectResourceSourceState({...base,...patch}).status,'unavailable');
});
test('No project and an unfinished read remain distinct from source failure',()=>{
 assert.equal(projectResourceSourceState({...base,selected:false,available:false}).status,'scope');
 assert.equal(projectResourceSourceState({...base,loading:true,available:false}).status,'loading');
 assert.equal(projectResourceSourceState(base).status,'ready');
});
test('Permission and missing horizon explain the boundary without raw server errors',()=>{
 assert.match(projectResourceSourceState({...base,warning:'RESOURCE_READ_DENIED'}).description,/droits/);
 assert.match(projectResourceSourceState({...base,warning:'RESOURCE_HORIZON_UNAVAILABLE'}).description,/horizon/i);
 assert.doesNotMatch(projectResourceSourceState({...base,warning:'private database diagnostic'}).description,/private database/);
});
