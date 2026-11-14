import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getHrSkillsCopy} from '../../src/components/hr/HrSkillsCopy.ts';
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
 assert.match(source,/selectedId=skillValues.length===1\?staffingRecordId\(skillValues\[0\]\):null/);
 assert.match(source,/selectedId\?allCatalog\.find\(skill=>skill\.id===selectedId\)\?\?null:null/);
 assert.match(source,/setWorkspace\(\{library_skill:skill\?\.id\?\?''\}\)/);
 assert.match(source,/onClose=\{\(\)=>setSelected\(null\)\}/);
 assert.match(source,/canCopy=\{cap\.canExport\}/);
 assert.match(source,/canExport=\{cap\.canExport\}/);
 assert.match(source,/cap\.canWrite\?<P6Button/);
 assert.doesNotMatch(source,/service_role|supabase\.auth\.admin/);
});

test('an unavailable skill uses a localized recovery without removing other workspace filters',()=>{
 const absent='22222222-2222-4222-8222-222222222222';
 const query=new URLSearchParams(`tab=library&library_view=catalog&library_status=inactive&library_search=plan&library_skill=${absent}`);
 const reset=new URLSearchParams(mergeWorkspaceQuery(query,defaults,{library_skill:''}));
 assert.equal(reset.get('library_skill'),null);
 assert.equal(reset.get('library_view'),'catalog');
 assert.equal(reset.get('library_status'),'inactive');
 assert.equal(reset.get('library_search'),'plan');
 assert.match(source,/skillValues\.length>0&&!selected&&<P6EmptyState[^>]*title=\{copy\.unavailableSkill\.title\}[^>]*action=\{<P6Button onClick=\{\(\)=>setSelected\(null\)\}>/);
 assert.match(source,/\{selected&&<P6Drawer/);
 assert.equal(getHrSkillsCopy('FR').unavailableSkill.title,'Compétence indisponible');
 assert.equal(getHrSkillsCopy('EN').unavailableSkill.close,'Clear selection');
});

test('catalogue and radar round-trip preserves the resource and graph controls',()=>{
 const page=readFileSync('src/components/hr/HrTalentModulePage.tsx','utf8');
 const query=new URLSearchParams('tab=graphs&resource=employee&radar_dimension=skill&radar_chapter=Engineering&radar_series=declared&radar_page=1&radar_detail=1');
 const keys={tab:'',library_view:'',library_skill:'',library_origin:''};
 const skill='11111111-1111-4111-8111-111111111111';
 const opened=new URLSearchParams(mergeWorkspaceQuery(query,keys,{tab:'library',library_view:'catalog',library_skill:skill,library_origin:'radar'}));
 assert.equal(readWorkspaceQuery(opened,keys).library_skill,skill);
 const closed=new URLSearchParams(mergeWorkspaceQuery(opened,keys,{tab:'graphs',library_skill:'',library_origin:''}));
 for(const [key,value] of query)assert.equal(closed.get(key),value);
 assert.equal(closed.has('library_skill'),false);
 assert.match(page,/libraryView==='catalog'&&workspace.library_origin==='radar'\?returnToRadar:undefined/);
 assert.match(source,/<P6Button onClick=\{onReturnToRadar\}>\{copy.radarBack\}/);
 assert.equal(getHrSkillsCopy('FR').radarBack,'Revenir au radar');
 assert.equal(getHrSkillsCopy('EN').radarBack,'Return to radar');
});
