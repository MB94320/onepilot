import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {documentCatalogueScopeDefaults,documentCatalogueWorkspaceDefaults} from '../../src/lib/business/documentReferences.ts';
import {qualityDeliverableStatusMatches} from '../../src/components/quality/qualityDeliverablesCopy.ts';
import {readWorkspaceQuery,mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
test('Quality page view and scope survive URL reconstruction without local authority or object mutation',()=>{
 const defaults={view:'summary',search:'',project:'',status:''},aliases={search:'q',project:'projectId'};
 let query=new URLSearchParams('linkedObject=existing');
 query=new URLSearchParams(mergeWorkspaceQuery(query,defaults,{view:'pilotage',search:'QA',project:'project-a',status:'open'},aliases));
 assert.deepEqual(readWorkspaceQuery(query,defaults,aliases),{view:'pilotage',search:'QA',project:'project-a',status:'open'});
 const next=new URLSearchParams(mergeWorkspaceQuery(query,defaults,{view:'matrix'},aliases));assert.equal(next.get('projectId'),'project-a');assert.equal(next.get('linkedObject'),'existing');
 const reset=new URLSearchParams(mergeWorkspaceQuery(next,defaults,{search:'',project:'',status:''},aliases));assert.equal(reset.get('view'),'matrix');assert.equal(reset.get('q'),null);
 assert.equal(mergeWorkspaceQuery(reset,defaults,{unknown:'ignored'} as never,aliases),reset.toString());
});
test('the Deliverables URL keeps its original status, search and project across a locale change',()=>{
 const defaults={view:'summary',search:'',project:'',status:''},aliases={search:'q',project:'projectId'};
 const authored=new URLSearchParams('view=pilotage&projectId=atlas&status=Planifi%C3%A9&q=2026-11-14');
 const context=readWorkspaceQuery(new URLSearchParams(authored.toString()),defaults,aliases);
 assert.deepEqual(context,{view:'pilotage',search:'2026-11-14',project:'atlas',status:'Planifié'});
 assert.equal(qualityDeliverableStatusMatches('planned',context.status),true);
 assert.equal(qualityDeliverableStatusMatches('completed',context.status),false);
 const next=new URLSearchParams(mergeWorkspaceQuery(authored,defaults,{view:'charts'},aliases));
 assert.equal(next.get('q'),context.search);
 assert.equal(next.get('projectId'),context.project);
 assert.equal(next.get('status'),context.status);
});

test('document view, category and owner remain separate, and an explicit all-project filter is not lost',()=>{
 const defaults={view:'summary',category:'',owner:'',status:''};
 assert.deepEqual(readWorkspaceQuery(new URLSearchParams('view=alerts&category=procedure&owner=QA&status=approved'),defaults),{view:'alerts',category:'procedure',owner:'QA',status:'approved'});
 assert.equal(readWorkspaceQuery(new URLSearchParams('projectId=all'),{project:'initial'},{project:'projectId'}).project,'all');
});
test('active page workspaces use URL context while Planning retains its acquired implementation and tables remain opt-in',()=>{
 const operational=readFileSync('src/components/platform/OperationalModulePage.tsx','utf8'),documents=readFileSync('src/components/quality/QualityDocumentsWorkspace.tsx','utf8'),actions=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 assert.match(operational,/useWorkspaceQuery\(qualityContextDefaults,qualityContextAliases\)/);
 assert.match(operational,/isQuality\(mode\)\?updateContext/);
 assert.match(operational,/\[valueFor\(row,column\),column\.kind==='date'\?\(column\.displayValue\?\.\(row\)\?\?date\(String\(column\.raw\(row\)\?\?''\)\)\):''\]/);
 assert.match(operational,/haystack\.includes\(search\.trim\(\)\.toLocaleLowerCase\(locale\)\)\) && \(!project \|\| row\.project_id === project\) && statusMatches/);
 assert.match(operational,/deliveryCopy\?qualityDeliverableStatusMatches\(row.status,status\)/);
 assert.match(documents,/useWorkspaceQuery\(defaultContext\)/);
 assert.match(actions,/else updateActionContext\(\{view:next\}\)/);
 assert.match(actions,/if\(mode==='gantt'\)replacePlanningContext/);
 assert.match(actions,/const \{view:actionView,\.\.\.actionFilters\}=actionContext/);
 assert.match(actions,/mode === 'gantt' \? planningWorkspace.filters : actionFilters/);
 assert.doesNotMatch(actions,/localFilters|setLocalFilters/);
 const hook=readFileSync('src/components/p6/useWorkspaceQuery.ts','utf8');assert.match(hook,/window\.history\.replaceState/);assert.doesNotMatch(hook,/fetch\(|localStorage|supabase|router\.push/);
 const table=readFileSync('src/components/p6/P6DataTable.tsx','utf8');assert.match(table,/searchControl\?\.value \?\? \(contextKey\?context.search:localSearch\)/);
 assert.match(table,/contextKey\?:string/);
 assert.match(table,/filtersActive=\{Boolean\(search \|\| filtersActive \|\| activeHeaderFilters\)\}/);
 const registry=readFileSync('src/components/quality/QualityRegistry.tsx','utf8');assert.match(registry,/searchControl=\{searchControl\}/);
});

test('catalogue restoration keeps the selected document and clears only the declared scope',()=>{
 const defaults=documentCatalogueWorkspaceDefaults;
 const existing=new URLSearchParams('ged_view=alerts&ged_layout=table&ged_document=doc&other=retained');
 const populated=new URLSearchParams(mergeWorkspaceQuery(existing,defaults,{ged_q:'Dossier',ged_module:'quality',ged_phase:'delivery',ged_format:'PDF'}));
 assert.equal(readWorkspaceQuery(populated,defaults).ged_q,'Dossier');
 const cleared=new URLSearchParams(mergeWorkspaceQuery(populated,defaults,documentCatalogueScopeDefaults));
 assert.equal(cleared.get('ged_q'),null);
 assert.equal(cleared.get('ged_view'),'alerts');
 assert.equal(cleared.get('ged_document'),'doc');
 assert.equal(cleared.get('other'),'retained');
});
