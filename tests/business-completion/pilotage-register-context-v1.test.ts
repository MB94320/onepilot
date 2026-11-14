import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {emptyPilotageRegisterFilters,pilotageRegisterWorkspaceDefaults} from '../../src/lib/pilotage/registerContext.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

test('Pilotage register filters survive reload and preserve the selected record and workspace',()=>{
 const report='99999999-9999-4999-8999-999999999999';
 const initial=new URLSearchParams({
  pilotage_view:'pilotage',pilotage_layout:'table',pilotage_report:report,
  pilotage_search:'Atlas',pilotage_status:'published',pilotage_owner:'PMO',
  pilotage_axis:'performance',pilotage_end:'2026-12-31',
 });
 const reloaded=readWorkspaceQuery(initial,pilotageRegisterWorkspaceDefaults);
 assert.deepEqual({
  search:reloaded.pilotage_search,status:reloaded.pilotage_status,owner:reloaded.pilotage_owner,
  axis:reloaded.pilotage_axis,end:reloaded.pilotage_end,report:reloaded.pilotage_report,
 },{search:'Atlas',status:'published',owner:'PMO',axis:'performance',end:'2026-12-31',report});

 const analysis=new URLSearchParams(mergeWorkspaceQuery(initial,pilotageRegisterWorkspaceDefaults,{pilotage_view:'analyses'}));
 assert.equal(analysis.get('pilotage_report'),report);
 assert.equal(analysis.get('pilotage_search'),'Atlas');
 assert.equal(analysis.get('pilotage_status'),'published');
 assert.equal(analysis.get('pilotage_view'),'analyses');
});

test('reset removes only register filters and keeps exact navigation context',()=>{
 const report='99999999-9999-4999-8999-999999999999';
 const initial=new URLSearchParams({pilotage_project:'11111111-1111-4111-8111-111111111111',pilotage_report:report,
  pilotage_search:'Atlas',pilotage_status:'published',pilotage_owner:'PMO',pilotage_axis:'performance',pilotage_end:'2026-12-31'});
 const reset=new URLSearchParams(mergeWorkspaceQuery(initial,pilotageRegisterWorkspaceDefaults,emptyPilotageRegisterFilters));
 for(const key of Object.keys(emptyPilotageRegisterFilters))assert.equal(reset.has(key),false);
 assert.equal(reset.get('pilotage_report'),report);
 assert.equal(reset.get('pilotage_project'),'11111111-1111-4111-8111-111111111111');
});

test('the active register binds URL filters and does not present them as analysis or alert scope',()=>{
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(page,/useWorkspaceQuery\(pilotageRegisterWorkspaceDefaults\)/);
 assert.match(page,/const search=workspace\.pilotage_search, status=workspace\.pilotage_status/);
 assert.match(page,/setWorkspace\(emptyPilotageRegisterFilters\)/);
 assert.match(page,/scope: tab === "pilotage" && \(!focus \|\| focusedProject\) && <P6FilterBar/);
 assert.doesNotMatch(page,/const \[search, setSearch\] = useState/);
});
