import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const source=readFileSync('src/components/projects/ProjectAccessHistory.tsx','utf8');
const defaults={project_access_record:''};

test('the selected historical access record survives a fresh URL read',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const opened=mergeWorkspaceQuery(new URLSearchParams('view=access&project_scope=team'),defaults,{project_access_record:id});
 assert.equal(readWorkspaceQuery(new URLSearchParams(opened),defaults).project_access_record,id);
 assert.match(opened,/view=access/);
 assert.match(opened,/project_scope=team/);
});

test('closing the drawer preserves unrelated Project 360 context',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 const closed=mergeWorkspaceQuery(new URLSearchParams(`view=access&project_access_record=${id}`),defaults,{project_access_record:''});
 assert.equal(closed,'view=access');
});

test('the drawer resolves only a row returned by the guarded history source',()=>{
 assert.match(source,/useWorkspaceQuery\(\{project_access_record:""\}\)/);
 assert.match(source,/query\.data\?\.find\(grant=>grant\.id===context\.project_access_record\)\?\?null/);
 assert.match(source,/setContext\(\{project_access_record:grant\?\.id\?\?""\}\)/);
 assert.match(source,/onClose=\{\(\) => setSelected\(null\)\}/);
 assert.match(source,/canExport=\{false\}/);
 assert.match(source,/Aucun droit legacy n’est réactivé automatiquement/);
 assert.doesNotMatch(source,/service_role|supabase\.auth\.admin|canExport=\{true\}/);
});
