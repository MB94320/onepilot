import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

import {getFinanceCollectionsCopy} from '../../src/components/finance/financeCollectionsCopy.ts';
import {financeValuationCopy} from '../../src/components/finance/financeValuationCopy.ts';
import {financeReceivable} from '../../src/lib/business/financePeriods.ts';
import {financeCollectionCurrencyCoverage} from '../../src/lib/finance/collectionCurrencyCoverage.ts';
import {financeValuationAlertStatus,readFinanceValuationAlert} from '../../src/lib/finance/valuationAlerts.ts';
import {formatP6Month,formatP6Percent} from '../../src/lib/p6-ui/formatters.ts';

const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');

test('valuation rows keep the exact project currency instead of being labelled as EUR',()=>{
 assert.match(page,/const isValuation=mode==='margins'/);
 assert.match(page,/const projectCurrencyMeasures=localizedRegister\|\|isValuation/);
 for(const measure of ['production_amount','totalCost','marginAmount','etc','eac']){
  assert.match(page,new RegExp(`isValuation\\?collectionMoney\\(row\\.period\\?\\.${measure},row\\.currency\\):euro\\(row\\.period\\?\\.${measure}\\)`));
 }
 assert.match(page,/const amountKey=collectionMode\?'outstanding':expensesOnly\?'amount':isCash\?'net':isBilling\?'invoiced':'production';/);
 assert.match(page,/function renderRegisterCard[\s\S]*?const amountColumn=columns\.find\(column=>column\.key===amountKey\);[\s\S]*?\{amountColumn\?\.value\(row\)\}/);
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
 assert.equal(fr.signal.items['valuation-margin'].title,'Marges critiques');
 assert.equal(en.signal.items['valuation-margin'].title,'Critical margins');
 assert.equal(formatP6Percent(12.5,{locale:'fr',precision:1}),'12,5 %');
 assert.equal(formatP6Percent(12.5,{locale:'en',precision:1}),'12.5 %');
 assert.notEqual(formatP6Month('2026-09-01',{locale:'fr'}),formatP6Month('2026-09-01',{locale:'en'}));
 assert.match(page,/isValuation\?valuationCopy\.page:(?:expensesOnly\?expenseCopy\.page:)?basePage/);
 assert.match(page,/isValuation\?valuationCopy\.help:(?:expensesOnly\?expenseCopy\.help:)?financeHelp\(mode\)/);
 assert.match(page,/isValuation\?valuationCopy\.form\.fields\[field\.key\]:field\.label/);
 assert.match(page,/isValuation\?collectionMonth\(row\.period\?\.period_start\):month/);
 assert.match(page,/isValuation\?valuationPercent\(row\.period\?\.marginRate\):pct/);
});

test('valuation exports retain the existing fresh Finance READ EXPORT authority boundary',()=>{
 assert.match(page,/allowed:activeFinanceScope&&exportAuthority\.data\?\.canRead===true&&exportAuthority\.data\?\.canExport===true/);
 assert.match(page,/authorize:\(\)=>authorizeArtifact\("export"\)/);
 assert.match(page,/copy:\{allowed:activeFinanceScope&&exportAuthority\.data\?\.canRead===true,authorize:\(\)=>authorizeArtifact\("read"\)\}/);
 assert.match(page,/requestFinanceArtifactAuthority\(orgId,mode,action\)/);
 assert.match(page,/<P6DataTable<RegisterRow>[\s\S]*?rows=\{visible\}[\s\S]*?columns:exportColumns/);
 assert.match(page,/financeChartCoverage\.hasValues&&!currencyBlocksAggregation[\s\S]*?exportConfig=\{\{type:"bar"/);
 assert.match(page,/financeTrendCoverage\.hasValues&&!currencyBlocksAggregation[\s\S]*?exportConfig=\{\{type:"line"/);
});

test('valuation alerts distinguish measured zero, missing facts and actionable periods',()=>{
 const empty={outstanding:null,unbilled_revenue_amount:null,pca_amount:null,marginAmount:null,marginRate:null};
 const zero={outstanding:0,invoiced_amount:0,collected_amount:0,unbilled_revenue_amount:0,pca_amount:0,marginAmount:0,marginRate:null};
 for(const signal of ['valuation-receivables','valuation-billing','valuation-margin'] as const){
  assert.equal(financeValuationAlertStatus(empty,signal),null);
  assert.equal(financeValuationAlertStatus(zero,signal),false);
 }
 assert.equal(financeValuationAlertStatus({...empty,outstanding:6,invoiced_amount:10,collected_amount:4},'valuation-receivables'),true);
 assert.equal(financeValuationAlertStatus({...empty,outstanding:6},'valuation-receivables'),null);
 assert.equal(financeValuationAlertStatus({...empty,pca_amount:7},'valuation-billing'),true);
 assert.equal(financeValuationAlertStatus({...empty,unbilled_revenue_amount:0},'valuation-billing'),null);
 assert.equal(financeValuationAlertStatus({...empty,marginAmount:-1},'valuation-margin'),true);
 assert.equal(financeValuationAlertStatus({...empty,marginAmount:2,marginRate:8},'valuation-margin'),true);
 assert.equal(financeValuationAlertStatus({...empty,marginAmount:3,marginRate:18},'valuation-margin'),false);
 assert.equal(readFinanceValuationAlert('valuation-margin'),'valuation-margin');
 assert.equal(readFinanceValuationAlert('outstanding'),null);
});

test('the active valuation alert opens only reconciled positive source periods',()=>{
 const measures={unbilled_revenue_amount:null,pca_amount:null,marginAmount:null,marginRate:null};
 const receivables=[
  {...measures,id:'measured',outstanding_amount:60,invoiced_amount:100,collected_amount:40},
  {...measures,id:'derived',outstanding_amount:null,invoiced_amount:100,collected_amount:40},
  {...measures,id:'historical-gap',outstanding_amount:160,invoiced_amount:100,collected_amount:40},
  {...measures,id:'invalid-negative',outstanding_amount:-1,invoiced_amount:100,collected_amount:40},
  {...measures,id:'overcollected',outstanding_amount:30,invoiced_amount:100,collected_amount:120},
  {...measures,id:'unverified-closure',outstanding_amount:60,invoiced_amount:100,collected_amount:40,collection_status:'collected',invoice_reference:'INV-1'},
  {...measures,id:'attested-writeoff',outstanding_amount:60,invoiced_amount:100,collected_amount:40,collection_status:'written_off',invoice_reference:'INV-2',comment:'Approved exception'},
  {...measures,id:'recorded-zero',outstanding_amount:0,invoiced_amount:100,collected_amount:100},
 ];
 const states=receivables.map(row=>({id:row.id,state:financeValuationAlertStatus({...row,outstanding:financeReceivable(row).outstanding},'valuation-receivables')}));
 assert.deepEqual(states.filter(row=>row.state===true).map(row=>row.id),['measured','derived']);
 assert.deepEqual(states.filter(row=>row.state===null).map(row=>row.id),['historical-gap','invalid-negative','overcollected','unverified-closure']);
 assert.deepEqual(states.filter(row=>row.state===false).map(row=>row.id),['attested-writeoff','recorded-zero']);
 assert.match(financeValuationCopy.FR.signal.items['valuation-receivables'].cause,/après rapprochement/);
 assert.match(financeValuationCopy.EN.signal.items['valuation-receivables'].cause,/after reconciling/);
});

test('valuation opens source periods using the persisted scoped register and offers a return',()=>{
 assert.match(page,/const storesRegisterFilters=localizedRegister\|\|isValuation/);
 assert.match(page,/storesRegisterFilters\?workspace\.finance_search:localSearch/);
 assert.match(page,/storesRegisterFilters\?workspace\.finance_status:localStatusFilter/);
 assert.match(page,/const valuationPeriods=isValuation\?registerRows/);
 assert.match(page,/valuationPeriods\.filter\(row=>financeValuationAlertStatus\(row\.period,valuationAlert\)===true\)/);
 assert.match(page,/setWorkspace\(\{finance_view:'pilotage',finance_alert:signal,finance_record:''\}\)/);
 assert.match(page,/setWorkspace\(\{finance_view:'alerts',finance_alert:'',finance_record:''\}\)/);
 assert.match(page,/unavailable>0&&valuationCopy\.signal\.partial\(unavailable\)/);
 assert.match(page,/affected>0&&<P6Button aria-label=\{valuationCopy\.signal\.open/);
});
