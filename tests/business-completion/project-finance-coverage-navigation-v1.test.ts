import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {financeTimeCostsHref,readFinanceProjectScope} from '../../src/lib/business/financePeriods.ts';
import {readFinanceWorkspace} from '../../src/lib/finance/financeWorkspaceNavigation.ts';
import {projectFinanceCoverage,projectFinanceCoverageDescription} from '../../src/lib/projects/projectFinanceCoverage.ts';

test('financial coverage distinguishes no period, partial measures and recorded zeros',()=>{
 assert.deepEqual(projectFinanceCoverage([]),{periods:0,measuredCells:0,expectedCells:0,coverage:null,hasAnyMeasured:false,missing:[],counts:{production:0,costs:0,billed:0,plannedProduction:0,plannedCosts:0,pv:0,ev:0,ac:0}});
 const partial=projectFinanceCoverage([{production:0,costs:0,billed:null,plannedProduction:100,plannedCosts:50,pv:null,ev:null,ac:0}]);
 assert.equal(partial.hasAnyMeasured,true);
 assert.equal(partial.measuredCells,5);
 assert.equal(partial.coverage,62.5);
 assert.deepEqual(partial.missing,['billed','pv','ev']);
 assert.match(projectFinanceCoverageDescription(partial,'FR'),/Séries partielles : facturation, valeur planifiée, valeur acquise/);
 assert.match(projectFinanceCoverageDescription(partial,'EN'),/Missing series: invoicing, planned value, earned value/);
 const complete=projectFinanceCoverage([{production:0,costs:0,billed:0,plannedProduction:0,plannedCosts:0,pv:0,ev:0,ac:0}]);
 const completeFr=projectFinanceCoverageDescription(complete,'FR');
 assert.match(completeFr,/Toutes les séries attendues sont couvertes/);
 assert.doesNotMatch(completeFr,/Séries partielles|aucune/);
});

test('Project 360 suppresses empty charts and exposes the scoped governed Finance route',()=>{
 const project=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
 const finance=readFileSync(new URL('../../src/components/finance/FinanceOperationsPage.tsx',import.meta.url),'utf8');
 assert.match(project,/const financeCoverage=projectFinanceCoverage\(financialSeries\)/);
 assert.equal([...project.matchAll(/tab === "finance" && financeCoverage\.hasAnyMeasured/g)].length,2);
 assert.match(project,/Aucune période financière dans ce périmètre/);
 assert.match(project,/projectFinanceCoverageDescription\(financeCoverage,english\?'EN':'FR'\)/);
 assert.match(project,/href=\{scopedFinanceHref\}/);
 assert.match(finance,/href=\{`\/\$\{encodeURIComponent\(orgId\)\}\/projects\/\$\{encodeURIComponent\(focusedProject\.id\)\}\?view=finance`\}/);
});

test('coverage helper is a pure read model and never manufactures data',()=>{
 const source=readFileSync(new URL('../../src/lib/projects/projectFinanceCoverage.ts',import.meta.url),'utf8');
 assert.doesNotMatch(source,/fetch\(|createClient|supabase|insert\(|update\(|Math\.random/);
 assert.match(source,/A recorded[\s\S]*zero remains measured but does not prove/);
});

test('the restored overview shortcut opens canonical Time costs with the exact selected scope',()=>{
 const projectId='7fdf2ecd-818e-498c-89c1-123f42bbd7da';
 const href=financeTimeCostsHref('nexa-conseil',{projectId,year:'2026',month:'2026-11'});
 assert.ok(href);
 const url=new URL(href,'https://p6one.example');
 assert.equal(url.pathname,'/nexa-conseil/finance/marges');
 assert.deepEqual(readFinanceProjectScope(url.searchParams),{id:projectId});
 assert.equal(url.searchParams.get('finance_year'),'2026');
 assert.equal(url.searchParams.get('finance_month'),'2026-11');
 assert.deepEqual(readFinanceWorkspace('margins',{finance_section:url.searchParams.get('finance_section')??'',finance_view:''}),{section:'time-costs',presentation:'summary'});
 assert.equal(financeTimeCostsHref('nexa-conseil',{projectId:null,year:'2026',month:''}),null);
 assert.equal(financeTimeCostsHref('nexa-conseil',{year:'2026',month:'2026-99'}),'/nexa-conseil/finance/marges?finance_section=time-costs&finance_year=2026');
 const component=readFileSync(new URL('../../src/components/finance/FinanceOperationsPage.tsx',import.meta.url),'utf8');
 assert.match(component,/const overviewTimeCostsHref = mode==='overview' && activeFinanceScope && allowedModules\.includes\('projects'\)/);
 assert.match(component,/href=\{overviewTimeCostsHref\} prefetch=\{false\}>\{overviewCopy\.openAnalysis\}/);
});
