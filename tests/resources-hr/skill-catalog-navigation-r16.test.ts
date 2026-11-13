import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const source=readFileSync(new URL('../../src/components/hr/ResourceSkillLibraryWorkspace.tsx',import.meta.url),'utf8');
const defaults={library_status:'active',library_skill:''};

test('catalog selection survives status changes and a fresh URL read',()=>{
 const selected='11111111-1111-4111-8111-111111111111';
 const opened=mergeWorkspaceQuery(new URLSearchParams('tab=library&library_view=catalog'),defaults,{library_skill:selected});
 const filtered=mergeWorkspaceQuery(new URLSearchParams(opened),defaults,{library_status:'inactive'});
 const reloaded=readWorkspaceQuery(new URLSearchParams(filtered),defaults);
 assert.equal(reloaded.library_skill,selected);
 assert.equal(reloaded.library_status,'inactive');
 assert.match(filtered,/tab=library/);
 assert.match(filtered,/library_view=catalog/);
});

test('closing the drawer removes only its opt-in URL selection',()=>{
 const selected='11111111-1111-4111-8111-111111111111';
 const query=new URLSearchParams(`tab=library&library_view=catalog&library_status=inactive&library_skill=${selected}`);
 const closed=mergeWorkspaceQuery(query,defaults,{library_skill:''});
 assert.doesNotMatch(closed,/library_skill=/);
 assert.match(closed,/library_status=inactive/);
 assert.match(closed,/library_view=catalog/);
});

test('the active catalog resolves only an accessible row and keeps permissions unchanged',()=>{
 assert.match(source,/useWorkspaceQuery\(\{library_status:'active',library_skill:''\}\)/);
 assert.match(source,/allCatalog\.find\(skill=>skill\.id===workspace\.library_skill\)\?\?null/);
 assert.match(source,/setWorkspace\(\{library_skill:skill\?\.id\?\?''\}\)/);
 assert.match(source,/onClose=\{\(\)=>setSelected\(null\)\}/);
 assert.match(source,/canCopy=\{cap\.canExport\}/);
 assert.match(source,/canExport=\{cap\.canExport\}/);
 assert.match(source,/cap\.canWrite\?<P6Button/);
 assert.doesNotMatch(source,/service_role|supabase\.auth\.admin/);
});
