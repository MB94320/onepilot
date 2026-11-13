import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectRecordSelectionQuery,readProjectRecordSelection} from '../../src/lib/projects/planningWorkspaceNavigation.ts';

test('a planning record drawer survives F5 without dropping view, project or filters',()=>{
 const initial=new URLSearchParams('view=critical&projectId=project-1&status=active&q=jalon&foreign=kept');
 const opened=new URLSearchParams(projectRecordSelectionQuery(initial,'milestone-1'));
 assert.equal(readProjectRecordSelection(opened),'milestone-1');
 assert.equal(opened.get('view'),'critical');
 assert.equal(opened.get('projectId'),'project-1');
 assert.equal(opened.get('status'),'active');
 assert.equal(opened.get('q'),'jalon');
 assert.equal(opened.get('foreign'),'kept');
 const closed=new URLSearchParams(projectRecordSelectionQuery(opened,''));
 assert.equal(readProjectRecordSelection(closed),'');
 assert.equal(closed.get('recordId'),null);
 assert.equal(closed.get('projectId'),'project-1');
});

test('invalid oversized record context fails closed and the active page derives the drawer from filtered rows',()=>{
 const oversized='x'.repeat(129);
 assert.equal(readProjectRecordSelection(new URLSearchParams({recordId:oversized})), '');
 assert.equal(new URLSearchParams(projectRecordSelectionQuery(new URLSearchParams('projectId=p1'),oversized)).has('recordId'),false);
 const page=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 assert.match(page,/readProjectRecordSelection\(searchParams\)/);
 assert.match(page,/rows\.find\(row=>String\(row\.id\)===selectedRecordId\)/);
 assert.match(page,/projectRecordSelectionQuery\(current,row\?String\(row\.id\):''\)/);
 assert.match(page,/L’objet demandé n’est pas accessible dans le périmètre Projet filtré/);
 assert.doesNotMatch(page,/const \[selected, setSelected\] = useState/);
});
