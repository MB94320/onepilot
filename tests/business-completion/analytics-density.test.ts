import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import ts from 'typescript';
import {riskResidualDistribution,riskReviewDistribution} from '../../src/lib/projects/riskResidualDistribution.ts';

test('intrinsic grid has one/two tracks only, minimum 25rem and standard singleton does not span both tracks; KPI grids untouched',()=>{
 const css=readFileSync('src/components/p6/p6.css','utf8');
 const primitive=readFileSync('src/components/p6/P6ChartGrid.tsx','utf8');
 assert.match(primitive,/data-p6-chart-grid className="p6-analytics-grid"/);
 assert.match(css,/\.p6-analytics-grid\s*\{[\s\S]*?repeat\(auto-fill, minmax\(min\(100%, max\(25rem, calc\(\(100% - 1\.25rem\) \/ 2\)\)\), 1fr\)\)/);
 assert.doesNotMatch(css,/\.p6-analytics-grid > :last-child/);
 assert.match(css,/\[data-p6-chart-width="full"\]\s*\{\s*grid-column: 1 \/ -1/);
 const chart=readFileSync('src/components/p6/P6ChartCard.tsx','utf8');
 assert.match(chart,/width='standard'/);
 assert.match(chart,/data-p6-chart-width=\{width\}/);
 for(const path of ['finance/FinanceOperationsPage','pilotage/PilotageModulePage','platform/DocumentToolsPage','hr/HrAbsencesPage','hr/HrTimeActivitiesPage']){
  assert.match(readFileSync('src/components/'+path+'.tsx','utf8'),/<P6ChartGrid>/);
 }
 const kpi=readFileSync('src/components/p6/P6Primitives.tsx','utf8');assert.match(kpi,/xl:grid-cols-4/);
 for(const path of ['src/components/platform/OperationalModulePage.tsx','src/components/projects/ProjectAnalyticsPanel.tsx','src/components/golden/GoldenProjectCharts.tsx','src/components/p6/P6CommerceAnalysis.tsx','src/components/p6/P6CommerceCockpit.tsx','src/components/admin/AdminSaasControlPlane.tsx','src/components/admin/AdminUsersPage.tsx'])assert.match(readFileSync(path,'utf8'),/<P6ChartGrid>/);
});
test('Pilotage objectives history stays in a standard chart track on desktop',()=>{
 const pilotage=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(pilotage,/\bmode\s*===\s*["']objectives["']\s*&&\s*<P6ChartGrid>\s*<ObjectiveHistoryChart\b/);
 const historyCard=pilotage.match(/<HrChartCard\b[^>]*\btitle=\{copy\.title\}[^>]*\bnameKey:\s*"month"[^>]*>/);
 assert.ok(historyCard);
 assert.doesNotMatch(historyCard[0],/\bwidth\s*=\s*["']full["']/);
});
test('shared chart header keeps actions aligned and full description available with a two-line preview',()=>{
 const card=readFileSync('src/components/p6/P6ChartCard.tsx','utf8');
 const heading=card.split('data-p6-chart-heading')[1]?.split('data-p6-chart-description')[0]??'';
 assert.match(heading,/grid min-w-0/);assert.match(heading,/<h3[^]*<ProjectVisualActions/);assert.match(heading,/data-p6-chart-actions/);assert.doesNotMatch(heading,/<h3[^>]*truncate/);
 assert.match(card,/\{description && <div data-p6-chart-description className="mt-1 min-w-0"/);assert.match(card,/line-clamp-2 max-w-full break-words/);assert.match(card,/popoverTarget=\{descriptionId\}/);assert.match(card,/popover="auto"/);assert.match(card,/<p className="my-3 break-words text-sm">\{description\}<\/p>/);
 assert.match(card,/w-full shrink-0 p-4/);
 const css=readFileSync('src/components/p6/p6.css','utf8');
 assert.match(css,/\[data-p6-chart-actions\]\s*\{\s*grid-column: 1\s*\/\s*-1/);
 assert.match(css,/@container p6-chart-header \(min-width: 28rem\)[\s\S]+grid-column: auto/);
 const operational=readFileSync('src/components/platform/OperationalModulePage.tsx','utf8');
 assert.doesNotMatch(operational,/className="grid gap-5 xl:grid-cols-3"/);assert.match(operational,/width=\{148\}/);
});
test('freeze modules have no three/four-column grid of large chart cards (KPI/form/entity grids excluded)',()=>{
 const failures:string[]=[];
 const scan=(folder:string)=>{for(const entry of readdirSync(folder,{withFileTypes:true})){
  const path=join(folder,entry.name);if(entry.isDirectory()){scan(path);continue;}if(!path.endsWith('.tsx'))continue;
  const file=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const visit=(node:ts.Node)=>{
   if(ts.isJsxElement(node)){
    const classes=node.openingElement.attributes.properties.find(attribute=>ts.isJsxAttribute(attribute)&&attribute.name.getText(file)==='className');
    if(classes&&/grid-cols-[3-9]|repeat\(\s*[3-9]/.test(classes.getText(file))){
     const hasLargeChart=node.children.some(child=>ts.isJsxElement(child)?/Chart|Analytics|AnalysisChart/.test(child.openingElement.tagName.getText(file)):ts.isJsxSelfClosingElement(child)?/Chart|Analytics|AnalysisChart/.test(child.tagName.getText(file)):ts.isJsxExpression(child)&&/ChartCard|DistributionChart/.test(child.getText(file)));
     if(hasLargeChart)failures.push(`${path}:${file.getLineAndCharacterOfPosition(node.pos).line+1}`);
    }
   }ts.forEachChild(node,visit);
  };visit(file);
 }};
 for(const folder of ['admin','commerce','projects','quality','p6','golden','platform','hr','finance','pilotage'])scan(`src/components/${folder}`);
 assert.deepEqual(failures,[]);
});
test('residual exposure uses real measured 4x4 inputs and explicitly counts missing observations',()=>{
 const missing=riskResidualDistribution([{residual_probability:null,residual_impact:4}]);assert.equal(missing.measured,0);assert.deepEqual(missing.data,[]);
 const result=riskResidualDistribution([{residual_probability:2,residual_impact:2},{residual_probability:1,residual_impact:1},{residual_probability:null,residual_impact:4},{residual_probability:4,residual_impact:4,archived_at:'date'}]);
 assert.equal(result.measured,2);assert.equal(result.total,3);assert.deepEqual(result.data,[{label:'Significatif',value:1},{label:'Négligeable',value:1},{label:'Non évalué',value:1}]);
});
test('fourth analysis falls back only to real review dates, not invented deadlines or filler',()=>{
 assert.deepEqual(riskReviewDistribution([{due_date:'2026-01-01'}],'2026-10-20').data,[]);
 const result=riskReviewDistribution([{status:'open',review_date:'2026-10-19'},{status:'open',review_date:'2026-10-20'},{status:'open',review_date:'2026-10-21'},{status:'open',review_date:null},{status:'closed',review_date:'2026-10-19'}],'2026-10-20');
 assert.equal(result.total,4);assert.equal(result.measured,3);assert.equal(result.data.reduce((n,row)=>n+row.value,0),4);
 const operational=readFileSync('src/components/platform/OperationalModulePage.tsx','utf8');assert.match(operational,/residual.measured>0\?/);assert.match(operational,/reviews.measured>0\?/);
});
