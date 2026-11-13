import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectCreationChoices} from '../../src/lib/projects/creationChoices.ts';
test('first WBS task can be created on an authorized empty draft project',()=>{
 const empty={id:'new-canonical-project',status:'DRAFT',archived_at:null,tasks:[]};
 const populated={id:'existing-project',status:'active',archived_at:null,tasks:['task']};
 assert.deepEqual(projectCreationChoices([empty,populated]),[empty,populated]);
});
test('archived projects are excluded without inventing or broadening the source list',()=>{
 const available={id:'allowed',archived_at:null};
 const archived={id:'archived',archived_at:'2026-10-12'};
 const input=[available,archived];
 assert.deepEqual(projectCreationChoices(input),[available]);
 assert.deepEqual(input,[available,archived]);
 assert.deepEqual(projectCreationChoices([]),[]);
});
