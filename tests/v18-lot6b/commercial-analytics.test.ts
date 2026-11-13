import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commerceMetrics,type CommercialOpportunityMetric} from '../../src/lib/business/commerceMetrics.ts';
const base:CommercialOpportunityMetric={id:'a',title:'Étude',stage:'qualification',status:'ACTIVE',third_party_id:'client',estimated_revenue:100,estimated_cost:60,currency:'EUR',probability_percent:50,target_date:'2026-10-01',created_at:'2026-09-01T10:00:00Z'};
test('analysis uses actual fields, cohort denominator and margin on sales; target dates never stand for closed dates',()=>{
 const m=commerceMetrics([base,{...base,id:'b',stage:'won',estimated_revenue:200,created_at:'2026-10-01'},{...base,id:'c',stage:'lost',estimated_cost:null},{...base,id:'archived',status:'ARCHIVED'},{...base,id:'usd',currency:'USD',estimated_revenue:99999}],[{id:'client',legal_name:'Client',roles:['client'],address:{country:'FR',region:'Île-de-France'},status:'ACTIVE'}],'2026-10-04');
 assert.equal(m.pipeline,100);assert.equal(m.totalCount,3);assert.equal(m.winRate,50);assert.ok(Math.abs(m.conversionRate!-100/3)<1e-10);assert.equal(m.margins[0].marginPercent,40);assert.equal(m.margins.length,2);assert.equal(m.closedAmounts[0].volume,1);assert.equal(m.closedAmounts[1].volume,1);assert.deepEqual(m.trend.map(r=>[r.month,r.volume]),[['2026-09',2],['2026-10',1]]);assert.equal(m.geography[0].region,'Île-de-France');assert.equal(m.geography[0].count,1);assert.equal(m.overdue[0].id,'a');
});
test('missing costs and geography are unknown, never auto-inferred or treated as zero',()=>{const m=commerceMetrics([{...base,estimated_revenue:'',estimated_cost:null,target_date:null}],[],'2026-10-04');assert.equal(m.alerts.missingRevenue,1);assert.deepEqual(m.margins,[]);assert.deepEqual(m.geography,[]);assert.equal(m.unlocated,1);assert.deepEqual(m.overdue,[]);const empty=commerceMetrics([],[]);assert.equal(empty.conversionRate,null);assert.equal(empty.winRate,null);});
test('geographic pipeline retains only the recorded subtotal when a colocated opportunity lacks a value',()=>{
 const address={country_code:'FR',region:'11'};
 const source=[{id:'p',legal_name:'Test',roles:['client'],address,status:'active'}];
 for(const amounts of [[125,null],[null,125],[0,null]]){
  const metrics=commerceMetrics(amounts.map((amount,index)=>({...base,id:String(index),third_party_id:'p',estimated_revenue:amount})),source);
  assert.deepEqual(metrics.geography,[{id:'FR|11',country:'FR',region:'11',count:2,amount:null,knownAmount:amounts.find(value=>value!==null)}]);
 }
});
test('new analytics retain shared chart skin, full-height content, exports and honest labels',()=>{const s=readFileSync(new URL('../../src/components/p6/P6CommerceAnalysis.tsx',import.meta.url),'utf8'),cockpit=readFileSync(new URL('../../src/components/p6/P6CommerceCockpit.tsx',import.meta.url),'utf8');assert.match(s,/height="100%"/);assert.match(s,/domain=\{\[0,'auto'\]\}/);assert.match(s,/exportConfig/);assert.match(s,/copy.marginRate/);assert.match(s,/copy.cohort/);assert.match(cockpit,/P6CommerceAnalysis metrics/);assert.doesNotMatch(cockpit,/height=\{280\}|height=\{300\}/);assert.match(cockpit,/copy.excluded/);const copy=readFileSync(new URL('../../src/lib/p6-ui/commerceCockpitCopy.ts',import.meta.url),'utf8');assert.match(copy,/sans conversion implicite/);assert.match(copy,/No currency conversion was applied/);});
