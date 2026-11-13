import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseEcbReferenceCsv,ecbReferenceUrl,loadEcbReferenceBatch,proposeEcbReportingRate,type EcbReferenceBatch} from '../../src/lib/server/finance/ecbReferenceProvider.ts';
import {convertMoney,type MoneyValuationContext,type MoneySource} from '../../src/lib/business/money.ts';
const csv=readFileSync(new URL('../fixtures/ecb-reference-exr-20261019-23.csv',import.meta.url),'utf8');
const batch:EcbReferenceBatch={provider:'ECB',request_url:ecbReferenceUrl({currencies:['CAD','GBP','CHF','USD'],from:'2026-10-19',to:'2026-10-23'}),retrieved_at:'2026-11-01T12:00:00Z',content_sha256:createHash('sha256').update(csv).digest('hex'),...parseEcbReferenceCsv(csv)};
const proposal=(source_currency='CAD',target_currency='EUR',extra:Partial<Parameters<typeof proposeEcbReportingRate>[0]>={})=>proposeEcbReportingRate({batch,organization_id:'synthetic-org',id:'synthetic-rate',version:1,source_currency,target_currency,applicable_date:'2026-10-19',max_age_days:3,rate_decimal_places:12,rounding:'HALF_UP',...extra});
test('captured public ECB response is parsed as decimal observations with its verified content hash',()=>{
 assert.equal(batch.content_sha256,'efb9f4c2906489bd0cc61e18ee2ebaa3e266c177d8ee445ebfe7fa610ca42f63');assert.equal(batch.observations.length,20);assert.equal(batch.ignored_observations,0);assert.equal(batch.observations.find(v=>v.currency==='CAD'&&v.date==='2026-10-19')?.units_per_eur,'1.5798');
});
test('CAD, GBP and CHF inverse quotes match independent decimal reference calculations and remain drafts',()=>{
 for(const [currency,expected] of [['CAD','0.632991517914'],['GBP','1.187577934802'],['CHF','1.079796998164']]){const p=proposal(currency);assert.equal(p.status,'DRAFT_READY');if(p.status!=='DRAFT_READY')throw Error('draft required');assert.equal(p.rate.rate,expected);assert.equal(p.rate.status,'DRAFT');assert.equal(p.rate.valid_from,'2026-10-19');assert.equal(p.rate.valid_to,'2026-10-19');assert.equal(p.provenance.requires_independent_approval,true);assert.ok(p.provenance.exact_rate_denominator);}
});
test('EUR/USD uses direct quotation; same currency requires no provider conversion',()=>{
 const p=proposal('EUR','USD');assert.equal(p.status,'DRAFT_READY');if(p.status==='DRAFT_READY')assert.equal(p.rate.rate,'1.122500000000');assert.equal(proposal('EUR','EUR').status,'SAME_CURRENCY');
});
test('cross quotes require observations from one common publication date',()=>{
 const p=proposal('GBP','CAD');assert.equal(p.status,'DRAFT_READY');if(p.status==='DRAFT_READY'){assert.equal(p.provenance.observations.length,2);assert.equal(new Set(p.provenance.observations.map(o=>o.date)).size,1);assert.equal(BigInt(p.provenance.exact_rate_numerator)*BigInt(84205),BigInt(p.provenance.exact_rate_denominator)*BigInt(157980));}
});
test('weekend selection uses a bounded last common publication and never a future observation',()=>{
 const p=proposal('CAD','EUR',{applicable_date:'2026-10-25'});assert.equal(p.status,'DRAFT_READY');if(p.status==='DRAFT_READY'){assert.equal(p.rate.applicable_date,'2026-10-23');assert.equal(p.rate.valid_from,'2026-10-25');}
 assert.deepEqual(proposal('CAD','EUR',{applicable_date:'2026-10-25',max_age_days:1}),{status:'UNAVAILABLE',reason:'ECB_REFERENCE_STALE'});assert.deepEqual(proposal('CAD','EUR',{applicable_date:'2026-10-18'}),{status:'UNAVAILABLE',reason:'ECB_PAIR_NOT_COVERED'});
});
test('unsupported pair, conflicting publication and invalid quotation fail explicitly',()=>{
 assert.deepEqual(proposal('AED'),{status:'UNAVAILABLE',reason:'ECB_PAIR_NOT_COVERED'});const conflict={...batch,observations:[...batch.observations,{...batch.observations[0],units_per_eur:'1.2'}]};assert.deepEqual(proposal('CAD','EUR',{batch:conflict}),{status:'UNAVAILABLE',reason:'ECB_AMBIGUOUS_OBSERVATION'});
 assert.throws(()=>proposal('CAD','EUR',{batch:{...batch,observations:[{...batch.observations[0],units_per_eur:'0'}]}}),/INVALID_OBSERVATION/);
 assert.throws(()=>parseEcbReferenceCsv(csv.replace('1.5798','-1.5798')),/INVALID_RATE/);assert.throws(()=>parseEcbReferenceCsv(csv.replace('CURRENCY_DENOM','WRONG')),/INVALID_COLUMNS/);assert.throws(()=>parseEcbReferenceCsv(csv+'"unfinished'),/INVALID_CSV/);
});
test('publication status is not silently accepted as a valid rate',()=>{
 const altered=csv.replace('1.5798,A,F','1.5798,M,F'),p=parseEcbReferenceCsv(altered);assert.equal(p.observations.length,19);assert.equal(p.ignored_observations,1);
});
test('public request contains only fixed provider path, currencies and bounded dates',()=>{
 const url=ecbReferenceUrl({currencies:['GBP','CAD','CAD'],from:'2026-10-19',to:'2026-10-23'});assert.equal(new URL(url).origin,'https://data-api.ecb.europa.eu');assert.match(url,/D.CAD\+GBP.EUR.SP00.A/);assert.throws(()=>ecbReferenceUrl({currencies:['../../private'],from:'2026-10-19',to:'2026-10-23'}),/INVALID_REQUEST/);assert.throws(()=>ecbReferenceUrl({currencies:['USD'],from:'2024-01-01',to:'2026-10-23'}),/INVALID_REQUEST/);
});
test('loader returns traceable observations without any approval or tenant transmission',async()=>{
 const response=await loadEcbReferenceBatch({currencies:['CAD','GBP','CHF','USD'],from:'2026-10-19',to:'2026-10-23'},async(url,init)=>{assert.doesNotMatch(String(url),/synthetic-org|resource|amount/);assert.deepEqual(init?.headers,{Accept:'text/csv'});assert.equal(init?.redirect,'error');return new Response(csv,{status:200,headers:{'content-type':'text/csv'}});});assert.equal(response.status,'READY');if(response.status==='READY')assert.equal(response.batch.content_sha256,batch.content_sha256);
});
test('network/HTTP errors and out-of-range payload stay unavailable, never zero',async()=>{
 const i={currencies:['CAD'],from:'2026-10-19',to:'2026-10-23'};
 assert.deepEqual(await loadEcbReferenceBatch(i,async()=>{throw Error('secret network detail');}),{status:'UNAVAILABLE',reason:'ECB_SOURCE_UNAVAILABLE'});assert.deepEqual(await loadEcbReferenceBatch(i,async()=>new Response('',{status:503})),{status:'UNAVAILABLE',reason:'ECB_HTTP_503'});assert.deepEqual(await loadEcbReferenceBatch(i,async()=>new Response(csv,{status:200})),{status:'UNAVAILABLE',reason:'ECB_RESPONSE_OUTSIDE_REQUEST'});
});
test('canonical conversion refuses draft rates; unit-only approval simulation matches independent 100CAD/EUR reference',()=>{
 const p=proposal();assert.equal(p.status,'DRAFT_READY');if(p.status!=='DRAFT_READY')throw Error('draft required');
 const source:MoneySource={id:'synthetic-cost',organization_id:'synthetic-org',amount_decimal:'100',currency_code:'CAD',applicable_date:'2026-10-19',nature:'operational_cost'};
 const context:MoneyValuationContext={organization_id:'synthetic-org',reporting_currency:'EUR',configuration_status:'CONFIGURED',policy:{id:'synthetic-policy',version:1,organization_id:'synthetic-org',reporting_currency:'EUR',effective_from:'2026-01-01',effective_to:null,rounding:'HALF_UP',decimal_places:2,allow_negative:true,max_rate_age_days:3,rate_type_by_nature:{operational_cost:'ecb_reference_reporting'}},rates:[p.rate]};
 const before=structuredClone(source);assert.equal(convertMoney(source,context).conversion_status,'RATE_MISSING');const simulated=convertMoney(source,{...context,rates:[{...p.rate,status:'APPROVED'}]});assert.equal(simulated.target_amount,'63.30');assert.equal(simulated.rate_source,p.rate.source);assert.deepEqual(source,before);assert.throws(()=>convertMoney({...source,organization_id:'other'},context),/TENANT_MISMATCH/);
});
