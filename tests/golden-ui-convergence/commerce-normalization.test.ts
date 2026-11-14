import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read=(path:string)=>readFileSync(path,'utf8');

test('source contract: opportunity export retains currency, locale date and localized status without changing table values',()=>{
  const table=read('src/components/p6/P6DataTable.tsx');
  assert.match(table,/exportColumns\s*=\s*exportConfig\?\.columns\s*\?\?\s*displayColumns\.map/);
  assert.match(table,/columns=\{exportColumns\}/);
  const business=read('src/components/p6/P6BusinessWorkspace.tsx');
  assert.match(business,/columns:module==='commerce'\?/);
  assert.match(business,/label:text\('Devise du montant','Currency'\),value:\(r:Row\)=>r.currency\?\?text/);
  assert.match(business,/label:text\('Statut','Status'\),value:\(r:Row\)=>statusLabel\(r.status\)/);
  assert.match(business,/label:text\('Échéance','Target date'\),value:\(r:Row\)=>formatP6Date\(r.close_date,\{locale\}\)/);
  assert.match(business,/label:text\('Probabilité \(%\)','Probability \(%\)'\)/);
});

test('source contract: opportunity financial fields identify the current currency',()=>{
  const business=read('src/components/p6/P6BusinessWorkspace.tsx');
  assert.match(business,/text\('Montant estimé','Estimated amount'\)\} \(\$\{fields.currency/);
  assert.match(business,/text\('Coût estimé','Estimated cost'\)\} \(\$\{fields.currency/);
});

test('source contract: pipeline and weighted forecast KPI match their chart series identity',()=>{
  const cockpit=read('src/components/p6/P6CommerceCockpit.tsx');
  assert.match(cockpit,/kpis:<P6KpiGrid>/);
  assert.match(cockpit,/label=\{copy.openPipeline\} value=\{euro\(invalidPeriod\?null:model.pipeline\)\}[^>]+accent="indigo"/);
  assert.match(cockpit,/label=\{copy.weightedPipeline\} value=\{euro\(invalidPeriod\?null:model.weighted\)\}[^>]+tone="info"/);
  const forecast=read('src/components/commerce/CommercialForecastPage.tsx');
  assert.match(forecast,/label=\{copy.pipeline\} value=\{euro\(emptyPartialScope \? null : model.pipeline\)\}[^>]+accent="indigo"/);
  assert.match(forecast,/label=\{copy.weightedForecast\} value=\{euro\(emptyPartialScope \? null : model.weighted\)\}[^>]+tone="info"/);
});

test('source contract: one compact neutral KPI engine handles the semantic palette',()=>{
  const page=read('src/components/golden/GoldenPage.tsx');
  const kpi=page.slice(page.indexOf('export function GoldenKpi'),page.indexOf('export type GoldenAccent'));
  assert.match(kpi,/min-h-20/);
  assert.match(kpi,/h-9 w-9/);
  assert.doesNotMatch(kpi,/bg-gradient|h-24/);
  for(const color of ['indigo','sky','emerald','amber','rose','slate']) assert.match(kpi,new RegExp(color+':'));
  const tiers=read('src/components/commerce/ThirdPartiesWorkspace.tsx');
  assert.doesNotMatch(tiers,/<KPICard|components\/ui\/KPICard/);
  assert.match(tiers,/<P6KpiCard/);
  assert.doesNotMatch(read('src/components/p6/p6.css'),/\[data-p6-kpi-tone=/);
});

test('source contract: perimeter uses a neutral header and precedes cockpit workflow',()=>{
  const source=read('src/components/golden/GoldenPage.tsx');
  const filter=source.slice(source.indexOf('export function GoldenFilterBlock'),source.indexOf('export function GoldenFormSection'));
  assert.doesNotMatch(filter,/bg-gradient/);
  const cockpit=read('src/components/p6/P6CommerceCockpit.tsx');
  assert.ok(cockpit.indexOf('<P6FilterBar')<cockpit.indexOf('<P6WorkflowSelector'));
});

test('Tiers composes its Golden scope before the workflow and retains the directory URL state',()=>{
  const page=read('src/components/commerce/ThirdPartiesPage.tsx');
  const workspace=read('src/components/commerce/ThirdPartiesWorkspace.tsx');
  assert.match(page,/<ThirdPartiesWorkspace header=\{header\}/);
  const composition=workspace.slice(workspace.indexOf('return <P6PageShell composition='),workspace.indexOf('data-p6-business-surface='));
  assert.match(composition,/header,\s+form:[\s\S]*kpis:<P6KpiGroup>[\s\S]*scope:<GoldenFilterPanel[\s\S]*selector:<P6WorkflowSelector/);
  assert.match(composition,/aria-label=\{copy\.organizationType\} value=\{role\}/);
  const copy=read('src/components/commerce/thirdPartyWorkspaceCopy.ts');
  assert.match(copy,/organizationType:'Type d’organisation'/);
  assert.match(copy,/organizationType:'Organization type'/);
  assert.match(workspace,/workspaceSearch.get\('entityView'\)\?\?initialTab/);
  assert.match(workspace,/workspaceSearch.get\('partyRole'\)\?\?initialRole/);
  assert.match(workspace,/`table\.\$\{entityTab\}\.search`/);
  assert.equal([...workspace.matchAll(/searchControl=\{searchControl\}/g)].length,2);
  assert.match(workspace,/<P6PageActions>\{canWrite&&<P6Button variant="primary"/);
});

test('source contract: forecast cards and stages use common primitives',()=>{
  const forecast=read('src/components/commerce/CommercialForecastPage.tsx');
  assert.match(forecast,/renderCard=\{\(row\) => \{[^}]*return <P6EntityCard/);
  assert.doesNotMatch(forecast,/renderCard=\{\(row\) => <article/);
  assert.match(forecast,/render: \(row\) => <P6OpportunityStageBadge/);
  assert.match(forecast,/render: \(row\) => percent\(row.probability_percent\)/);
});

test('source contract: weighted series, money, percent and dates share presentation',()=>{
  const cockpit=read('src/components/p6/P6CommerceCockpit.tsx');
  assert.match(cockpit,/key:'weighted',label:copy.weighted,color:p6ChartSeries.secondary/);
  assert.match(cockpit,/month:formatP6Month\(row.month,\{locale\}\)/);
  const forecast=read('src/components/commerce/CommercialForecastPage.tsx');
  assert.match(forecast,/key: "weighted", label: copy.weighted, color: p6ChartSeries.secondary/);
  assert.match(forecast,/month: monthLabel\(row.month\)/);
  assert.match(forecast,/formatP6Month\([^\n]+locale/);
  assert.match(forecast,/formatP6Currency\(value, \{ locale/);
  assert.match(forecast,/formatP6Percent\(value, \{ locale/);
  assert.match(forecast,/formatP6Date\(value, \{ locale/);
  const analysis=read('src/components/p6/P6CommerceAnalysis.tsx');
  for(const field of ['sale','cost','margin']) assert.match(analysis,new RegExp('render:r=>formatP6Currency\\(r\\.'+field+',\\{locale\\}\\)'));
  assert.match(analysis,/const amount=\(value:number\|null\|undefined\)=>formatP6Currency\(value,\{locale,fallback:geographyCopy\.unavailable\}\)/);
  assert.match(analysis,/\{key:'amount',label:copy\.pipeline,value:row=>row\.amount,render:row=>amount\(row\.amount\),filter:\{kind:'number'\}\}/);
  assert.match(analysis,/render:r=>formatP6Date\(r.date,\{locale\}\)/);
  assert.match(analysis,/render:r=>formatP6Percent\(r.marginPercent/);
});

test('source contract: details expose existing permission-gated editors',()=>{
  assert.match(read('src/components/p6/P6BusinessWorkspace.tsx'),/actions=\{entityDetail.canWrite&&module==='commerce'/);
  const documents=read('src/components/p6/P6CommercialDocuments.tsx');
  assert.match(documents,/actions=\{<>\{detailOpportunityHref&&<Link[^>]+href=\{detailOpportunityHref\}[^>]*>\{copy\.openOpportunity\}<\/Link>\}\{detail.canWrite&&<P6Button/);
  assert.match(documents,/\{detail.canWrite&&<P6Button onClick=\{\(\)=>open\(detail\)\}>\{copy\.edit\}<\/P6Button>\}/);
  assert.match(documents,/const detailVisible=!linkedOrderId&&!linkedQuoteId&&!ptfQuote&&edit===undefined&&!accept/);
  assert.doesNotMatch(documents,/detail.canWrite&&[^}]*detailOpportunityHref/);
  const tiers=read('src/components/commerce/ThirdPartiesWorkspace.tsx');
  assert.match(tiers,/onEdit=\{canWrite\?\(\)=>setFormParty/);
  assert.match(tiers,/onEdit=\{canWrite\?\(\)=>setFormContact/);
});

test('source contract: canonical field styling and read-only date picker are retained',()=>{
  for(const file of ['P6BusinessWorkspace','P6CommercialDocuments','P6OrganizationContactForm']) assert.match(read(`src/components/p6/${file}.tsx`),/const input=goldenInputClassName\+' mt-1'/);
  const date=read('src/components/p6/P6DateInput.tsx');
  assert.match(date,/readOnly=\{readOnly\}/);
  assert.match(date,/disabled=\{disabled\|\|readOnly\}/);
  assert.match(date,/textInput.current\?\.setCustomValidity\(''\)/);
});
