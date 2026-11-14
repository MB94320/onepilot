import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {staffingCoverageCopy} from '../../src/lib/hr/staffingNeedCopy.ts';

const read=(path:string)=>readFileSync(path,'utf8');
const route=(path:string)=>read('src/app/[orgId]/(protected)/'+path+'/page.tsx');
const component=(path:string)=>read('src/components/'+path+'.tsx');

test('affected commerce routes mount their Golden coverage consumers',()=>{
 assert.match(route('commerce'),/P6CommerceCockpit/);
 assert.match(route('commerce/previsions'),/CommercialForecastPage/);
 assert.match(route('commerce/tiers'),/ThirdPartiesPage/);
 assert.match(component('commerce/ThirdPartiesPage'),/<ThirdPartiesWorkspace\b/);
 for(const path of ['p6/P6CommerceCockpit','commerce/CommercialForecastPage']){
  const notice=[...component(path).matchAll(/<P6CoverageNotice\b[\s\S]*?<\/P6CoverageNotice>/g)].find(match=>match[0].includes('model.hasMissingAmounts'))?.[0];
  assert.ok(notice,path);
  assert.match(notice,/\{\s*truncated\s*&&/);
  assert.match(notice,/\{\s*model\.hasMissingAmounts\s*&&/);
 }
 const directory=component('commerce/ThirdPartiesWorkspace');
 assert.match(directory,/<P6CoverageNotice\b[^<]*"warning"\s*:\s*"info"/);
 assert.match(directory,/read-only mode/);
 assert.match(directory,/Records are never merged automatically/);
});

test('Staffing distinguishes missing absence inputs from historical time and retains chart scope',()=>{
 const staffing=route('rh/charge');
 assert.match(staffing,/<ResourceStaffingNeeds\b/);
 assert.match(staffing,/data\.sourceNotices\.length\s*>\s*0\s*&&\s*<P6CoverageNotice/);
 assert.match(staffing,/data\.sourceNotices\.map\(notice\s*=>\s*<p key=\{notice\}>\{coverageCopy\[notice\]\}/);
 assert.match(staffing,/\{partial\s*&&\s*<P6CoverageNotice\b[^>]*\{coverageCopy\.partialComparison\}/);
 assert.match(staffingCoverageCopy('FR').missingAbsences,/capacité nette/);
 assert.match(staffingCoverageCopy('EN').historicalTime,/Links to projects are unavailable/);
 assert.match(staffingCoverageCopy('EN').comparison('2 / 4'),/2 \/ 4.*same resource groups/);
});

test('GED and Finance place notices in the affected branches of their real routes',()=>{
 assert.match(route('documents/bibliotheque'),/DocumentToolsPage/);
 const documents=component('platform/DocumentToolsPage');
 const fileBranch=documents.slice(documents.indexOf('P6DocumentVersionHistory orgId='));
 const versionNotice=fileBranch.match(/\{versionAddressPresent\s*\?\s*<P6CoverageNotice[\s\S]*?<\/P6CoverageNotice>/)?.[0]??'';
 assert.match(versionNotice,/versionRecoveryCopy\.noMasterDetail/);
 assert.doesNotMatch(versionNotice,/downloadMaster/);
 assert.match(fileBranch,/<\/P6CoverageNotice>\s*:\s*selected\.fileReferenced\s*\?\s*renderMasterDownloadActions\(masterCopy\.label\)\s*:\s*<P6CoverageNotice[^>]*>\{detailCopy\.missingMaster\}/);
 assert.match(documents,/function renderMasterDownloadActions[\s\S]*?if\(!selected\?\.fileReferenced\)return null;[\s\S]*?<P6Button[^>]+disabled=\{!masterExportReady\|\|downloading\}/);
 for(const path of ['finance','finance/facturation','finance/recouvrement','finance/tresorerie']){
  assert.match(route(path),/FinanceOperationsPage/);
 }
 const finance=component('finance/FinanceOperationsPage');
 assert.match(finance,/currencyBlocksAggregation\s*\|\|\s*financeSummary\.undatedPeriodCount\s*>\s*0\s*\|\|\s*financeChartCoverage\.hasGaps\s*\|\|\s*financeTrendCoverage\.hasGaps/);
 assert.match(finance,/tone=\{currencyBlocksAggregation\s*\|\|\s*financeSummary\.undatedPeriodCount\s*>\s*0\s*\?\s*'warning'\s*:\s*'info'\}/);
 assert.match(finance,/\{currencyBlocksAggregation&&<p>\{currencyCoverageLabel\}<\/p>\}/);
 assert.match(finance,/Recorded amounts still contribute to totals/);
});

test('Pilotage groups three graph slots and renders its decision card outside the grid',()=>{
 for(const path of ['pilotage/rapports','pilotage/objectifs'])assert.match(route(path),/PilotageModulePage/);
 const source=component('pilotage/PilotageModulePage');
 assert.match(source,/data\.unavailableSources\.length\s*>\s*0\s*\|\|\s*data\.cappedSources\.length\s*>\s*0\)\s*&&\s*<P6CoverageNotice/);
 const file=ts.createSourceFile('PilotageModulePage.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const grids:ts.JsxElement[]=[];
 const visit=(node:ts.Node)=>{
  if(ts.isJsxElement(node)&&node.openingElement.tagName.getText(file)==='P6ChartGrid')grids.push(node);
  ts.forEachChild(node,visit);
 };
 visit(file);
 const grid=grids.find(candidate=>candidate.getText(file).includes('objectiveSeriesHasValues'));
 assert.ok(grid);
 assert.deepEqual(grid.children.flatMap(child=>ts.isJsxExpression(child)&&child.expression&&ts.isConditionalExpression(child.expression)?[child.expression.condition.getText(file)]:[]),[
  'objectiveSeriesHasValues','financeChartCoverage.hasValues','projectSeries.length > 0',
 ]);
 assert.doesNotMatch(grid.getText(file),/reportCopy\.analysis\.decisionTitle/);
 assert.ok(ts.isJsxElement(grid.parent));
 assert.ok(grid.parent.children.some(child=>ts.isJsxElement(child)&&child!==grid&&child.getText(file).includes('reportCopy.analysis.decisionTitle')));
});
