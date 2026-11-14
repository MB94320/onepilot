import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectDetailFromPortfolioHref,projectPortfolioHref} from '../../src/lib/projects/projectPortfolioNavigation.ts';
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

const project='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const base='http://localhost:3000';

test('a portfolio row restores the original authorized register after Project 360 navigation and F5',()=>{
 const filters={
  view:'pilotage',q:'Nord & Projets',projectId:'all',clientId:'commerce:'+other,managerId:other,status:'active',
  'table.project-portfolio.view':'cards','table.project-portfolio.search':'2026','table.project-portfolio.sort':'0-Référence','table.project-portfolio.direction':'desc',
  projectColumnFilters:'{"3":["Actif"]}','table.project-portfolio.filters':'{"0-Référence":{"text":"AST"}}',
 };
 const initial=new URLSearchParams({...filters,edit:project,returnTo:'https://example.invalid'});
 const href=projectDetailFromPortfolioHref('asteria-industries',project,initial);
 assert.ok(href);
 const opened=new URL(href,base);
 assert.equal(opened.pathname,'/asteria-industries/projects/'+project);
 assert.deepEqual([...opened.searchParams.keys()],['portfolioSource','portfolioScope']);
 opened.searchParams.set('view','quality');
 opened.searchParams.set('q','local detail search');
 const back=new URL(projectPortfolioHref('asteria-industries',project,opened.searchParams),base);
 assert.equal(back.pathname,'/asteria-industries/projects');
 assert.deepEqual(Object.fromEntries(back.searchParams),filters);
 assert.equal(projectPortfolioHref('asteria-industries',project,new URL(projectDetailFromPortfolioHref('asteria-industries',project,new URLSearchParams())!,base).searchParams),'/asteria-industries/projects');
});

test('a stale or duplicated cursor cannot replace the default portfolio target',()=>{
 const params=new URLSearchParams({portfolioSource:project,portfolioScope:'q=one&q=two&projectId='+other+'&view=projectSummary&table.project-portfolio.view=kanban'});
 assert.equal(projectPortfolioHref('nexa',project,params),'/nexa/projects');
 assert.equal(projectPortfolioHref('nexa',other,params),'/nexa/projects?projectId='+other);
 params.append('portfolioScope','q=other');
 assert.equal(projectPortfolioHref('nexa',project,params),'/nexa/projects?projectId='+project);
 params.delete('portfolioScope');
 params.append('portfolioSource',project);
 assert.equal(projectPortfolioHref('nexa',project,params),'/nexa/projects?projectId='+project);
 assert.equal(projectDetailFromPortfolioHref('nexa','historical-name',new URLSearchParams()),null);
});

test('the active portfolio consumes the persisted project filter and Project 360 uses the governed helper',()=>{
 const portfolio=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 const detail=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(portfolio,/project:'projectId'/);
 assert.match(portfolio,/useWorkspaceQuery\(actionDefaults,actionContextAliases\)/);
 assert.match(portfolio,/row\.id === filters\.project/);
 assert.match(portfolio,/row\.project_id === filters\.project/);
 assert.match(portfolio,/projectDetailFromPortfolioHref\(orgId,String\(row\.id\),searchParams\)/);
 assert.match(detail,/projectPortfolioHref\(orgId,id,searchParams\)/);
 assert.match(detail,/actions=\{<Link href=\{portfolioHref\}/);
 assert.match(detail,/Back to the portfolio/);
 assert.doesNotMatch(detail,/\[`\/\$\{encodeURIComponent\(orgId\)\}\/projects`, "Portefeuille"/);
});
