import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {qualityDeliverableSelection,resolveQualityDeliverable} from '../../src/lib/projects/qualityDeliverableNavigation.ts';
import {mergeWorkspaceQuery,readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const projectId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const otherProject='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const recordId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const record={id:recordId,project_id:projectId,archived_at:null};
const defaults={view:'summary',project:'',search:'',status:'',recordId:'',recordProjectId:''};
const aliases={project:'projectId',search:'q'};

test('an explicit Project and recordId reopen the exact deliverable after F5 and close preserves register filters',()=>{
 const original=new URLSearchParams(`view=pilotage&projectId=${projectId}&q=design&status=open`);
 const link=new URLSearchParams(original);
 link.set('recordId',recordId);
 const reopened=readWorkspaceQuery(link,defaults,aliases);
 assert.equal(resolveQualityDeliverable(reopened,[record]),record);
 assert.equal(mergeWorkspaceQuery(link,defaults,qualityDeliverableSelection(),aliases),original.toString());
});

test('a row opened from the all-projects register keeps the filter unmodified on open and close',()=>{
 const original=new URLSearchParams('view=pilotage&q=design&status=open');
 const link=new URLSearchParams(mergeWorkspaceQuery(original,defaults,qualityDeliverableSelection(record),aliases));
 assert.equal(link.get('projectId'),null);
 assert.equal(link.get('recordProjectId'),projectId);
 assert.equal(resolveQualityDeliverable(readWorkspaceQuery(link,defaults,aliases),[record]),record);
 assert.equal(mergeWorkspaceQuery(link,defaults,qualityDeliverableSelection(),aliases),original.toString());
});

test('missing, archived, malformed, other-project and filtered-out rows cannot open a deliverable',()=>{
 const exact={project:projectId,recordId,recordProjectId:''};
 assert.equal(resolveQualityDeliverable(exact,[]),null);
 assert.equal(resolveQualityDeliverable(exact,[{...record,archived_at:'2026-11-14'}]),null);
 assert.equal(resolveQualityDeliverable(exact,[{...record,project_id:otherProject}]),null);
 assert.equal(resolveQualityDeliverable({...exact,recordProjectId:otherProject},[record]),null);
 assert.equal(resolveQualityDeliverable({...exact,project:''},[record]),null);
 assert.equal(resolveQualityDeliverable({...exact,recordId:'AST-LIV-005'},[record]),null);
 assert.deepEqual(qualityDeliverableSelection({id:recordId}),{recordId:'',recordProjectId:''});
});

test('the active Quality route opens the existing protected drawer from the filtered register',()=>{
 const route=readFileSync(new URL('../../src/app/[orgId]/(protected)/qualite/livrables/page.tsx',import.meta.url),'utf8');
 const page=readFileSync(new URL('../../src/components/platform/OperationalModulePage.tsx',import.meta.url),'utf8');
 assert.match(route,/mode="deliverables"/);
 assert.match(page,/mode==='deliverables'&&context\.recordId&&context\.view==='summary'\?'pilotage'/);
 assert.match(page,/resolveQualityDeliverable\(context,filteredRows\)/);
 assert.match(page,/mode==='deliverables'\)\{setQualityDelivery\(null\);updateContext\(\{view:'pilotage',\.\.\.qualityDeliverableSelection\(row\)\}\)/);
 assert.match(page,/selectedDeliverable&&<QualityDeliverableContext[^>]+row=\{selectedDeliverable\} initialMode="view" canWrite=\{query\.data\.canWrite\}/);
 assert.match(page,/deliverableRequested&&!selectedDeliverable&&<P6EmptyState title=\{english\?'Deliverable unavailable'/);
});
