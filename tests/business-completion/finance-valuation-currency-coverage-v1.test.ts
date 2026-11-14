import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeValuationCopy} from '../../src/components/finance/financeValuationCopy.ts';
import {financeCollectionCurrencyCoverage} from '../../src/lib/finance/collectionCurrencyCoverage.ts';
import {formatP6Month,formatP6Percent} from '../../src/lib/p6-ui/formatters.ts';

const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');

test('valuation rows keep the exact project currency instead of being labelled as EUR',()=>{
 assert.match(page,/const isValuation=mode==='margins'/);
 assert.match(page,/const projectCurrencyMeasures=localizedRegister\|\|isValuation/);
 for(const measure of ['production_amount','totalCost','marginAmount','etc','eac']){
  assert.match(page,new RegExp(`isValuation\\?collectionMoney\\(row\\.period\\?\\.${measure},row\\.currency\\):euro\\(row\\.period\\?\\.${measure}\\)`));
 }
 assert.match(page,/isValuation&&row\.kind==='period'\?collectionMoney\(row\.period\.production_amount,row\.currency\)/);
 assert.match(page,/currency:financeCollectionCurrencyCode\(project\?\.currency\)/);
});

test('valuation totals and charts fail closed for mixed or incomplete currencies',()=>{
 assert.equal(financeCollectionCurrencyCoverage(['EUR','USD']).state,'mixed');
 assert.equal(financeCollectionCurrencyCoverage(['EUR',null]).state,'partial');
 assert.deepEqual(financeCollectionCurrencyCoverage(['USD','USD']),{
  state:'single',currency:'USD',currencies:['USD'],total:2,known:2,unknown:0,
 });
 assert.match(page,/const currencyBlocksAggregation=projectCurrencyMeasures&&visible\.length>0&&currencyCoverage\.state!=='single'/);
 assert.match(page,/const aggregateMoney=\(value:unknown\)=>isValuation\?consolidatedMoney\(value\):euro\(value\)/);
 assert.match(page,/const aggregateMarginRate=isValuation&&currencyBlocksAggregation\?null:marginRate/);
 assert.match(page,/value:aggregateMoney\(totals\.production\)/);
 assert.match(page,/value:aggregateMoney\(totalMargin\)\+" · "\+\(isValuation\?valuationPercent\(aggregateMarginRate\):pct\(aggregateMarginRate\)\)/);
 assert.match(page,/financeChartCoverage\.hasValues&&!currencyBlocksAggregation/);
 assert.match(page,/financeTrendCoverage\.hasValues&&!currencyBlocksAggregation/);
});

test('valuation exports, tooltips and warnings expose the attested currency contract',()=>{
 assert.match(page,/label:projectCurrencyMeasures&&consolidatedCurrency\?`\$\{series\.label\} \(\$\{consolidatedCurrency\}\)`/);
 assert.match(page,/description=\{projectCurrencyMeasures\?collectionsCopy\.analysis\.descriptionForCurrency\(consolidatedCurrency as string\)/);
 assert.match(page,/formatter=\{value=>projectCurrencyMeasures\?consolidatedMoney\(value\):euro\(value\)\}/);
 assert.match(page,/currencyBlocksAggregation&&<p>\{currencyCoverageLabel\}<\/p>/);
 assert.match(page,/\{aggregateMoney\(totals\.outstanding\)\} \{isValuation\?valuationCopy\.alerts\.receivablesAction/);
 assert.match(page,/isValuation\?valuationCopy\.alerts\.marginPrefix:[^}]+\} \{isValuation\?valuationPercent\(aggregateMarginRate\):pct\(aggregateMarginRate\)\}/);

 const fr=getFinanceCollectionsCopy('FR');
 const en=getFinanceCollectionsCopy('EN');
 assert.match(fr.currencyCoverage.mixed(['EUR','USD']),/aucun total multidevise/);
 assert.match(en.currencyCoverage.mixed(['EUR','USD']),/no multi-currency total/);
 assert.match(fr.currencyCoverage.partial(1,2,['EUR']),/montant non consolidé/);
 assert.match(en.currencyCoverage.partial(1,2,['EUR']),/amount not consolidated/);
});

test('valuation copy binds complete FR EN surfaces and locale-aware formats',()=>{
 const fr=financeValuationCopy.FR,en=financeValuationCopy.EN;
 assert.equal(fr.page.title,'Valorisation & marges');
 assert.equal(en.page.title,'Valuation & margins');
 assert.equal(fr.columns.costs,'Coût total');
 assert.equal(en.columns.costs,'Total cost');
 assert.equal(fr.form.save,'Enregistrer');
 assert.equal(en.form.save,'Save');
 assert.match(fr.alerts.marginPrefix,/Marge consolidée/);
 assert.match(en.alerts.marginPrefix,/Consolidated margin/);
 assert.equal(formatP6Percent(12.5,{locale:'fr',precision:1}),'12,5 %');
 assert.equal(formatP6Percent(12.5,{locale:'en',precision:1}),'12.5 %');
 assert.notEqual(formatP6Month('2026-09-01',{locale:'fr'}),formatP6Month('2026-09-01',{locale:'en'}));
 assert.match(page,/isValuation\?valuationCopy\.page:basePage/);
 assert.match(page,/isValuation\?valuationCopy\.help:financeHelp\(mode\)/);
 assert.match(page,/isValuation\?valuationCopy\.form\.fields\[field\.key\]:field\.label/);
 assert.match(page,/isValuation\?collectionMonth\(row\.period\?\.period_start\):month/);
 assert.match(page,/isValuation\?valuationPercent\(row\.period\?\.marginRate\):pct/);
});

test('valuation exports retain the existing fresh Finance READ EXPORT authority boundary',()=>{
 assert.match(page,/allowed:activeFinanceScope&&exportAuthority\.data\?\.canRead===true&&exportAuthority\.data\?\.canExport===true/);
 assert.match(page,/authorize:\(\)=>authorizeArtifact\("export"\)/);
 assert.match(page,/copy:\{allowed:activeFinanceScope&&exportAuthority\.data\?\.canRead===true,authorize:\(\)=>authorizeArtifact\("read"\)\}/);
 assert.match(page,/requestFinanceArtifactAuthority\(orgId,mode,action\)/);
 assert.match(page,/<DataExportMenu data=\{visible\} columns=\{exportColumns\}/);
 assert.match(page,/financeChartCoverage\.hasValues&&!currencyBlocksAggregation[\s\S]*?exportConfig=\{\{type:"bar"/);
 assert.match(page,/financeTrendCoverage\.hasValues&&!currencyBlocksAggregation[\s\S]*?exportConfig=\{\{type:"line"/);
});
