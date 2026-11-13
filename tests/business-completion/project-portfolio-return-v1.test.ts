import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectPortfolioHref} from '../../src/lib/projects/projectPortfolioNavigation.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const defaults={view:'pilotage',search:'',project:'all',client:'all',manager:'all'};
const aliases={search:'q',project:'projectId',client:'clientId',manager:'managerId'} as const;

test('project detail returns to the same tenant portfolio filtered on the current project',()=>{
 const href=projectPortfolioHref('asteria conseil','project / atlas');
 const url=new URL(href,'http://localhost');
 assert.equal(url.pathname,'/asteria%20conseil/projects');
 assert.equal(url.searchParams.get('projectId'),'project / atlas');
 assert.equal(readWorkspaceQuery(url.searchParams,defaults,aliases).project,'project / atlas');
 assert.throws(()=>projectPortfolioHref('','project'),/Organization is required/);
 assert.throws(()=>projectPortfolioHref('asteria',' '),/Project is required/);
});

test('the active portfolio consumes the persisted project filter and Project 360 uses the governed helper',()=>{
 const portfolio=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(portfolio,/project:'projectId'/);
 assert.match(portfolio,/useWorkspaceQuery\(actionDefaults,actionContextAliases\)/);
 assert.match(portfolio,/row\.id === filters\.project/);
 assert.match(portfolio,/row\.project_id === filters\.project/);
 assert.match(detail,/projectPortfolioHref\(orgId,id\)/);
 assert.doesNotMatch(detail,/\[`\/\$\{encodeURIComponent\(orgId\)\}\/projects`, "Portefeuille"/);
});
