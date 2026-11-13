import {test} from 'node:test';import assert from 'node:assert/strict';
import {CostTypes,costingLineAmounts,totalCosting,marginTone,compareCostingVersions,economicSnapshot,type CostingLine,type CostingVersion} from '../../src/lib/business/costing.ts';
const line:CostingLine={id:'l1',lot:'Lot 1',designation:'Étude',description:'Prestation',unit:'jour',quantity:'2.5',unitCost:'100.10',unitSalePrice:'200.20',costType:'PRESTATION'};
const v:CostingVersion={id:'v1',tenantId:'a',quoteId:'q',version:1,currency:'EUR',lines:[line],scope:'Étude',planning:'Octobre',assumptions:['Entrées fournies'],risks:['Délai']};
test('precise quantity x unit prices; cents round half up per line; margin is not markup',()=>{
 const a=costingLineAmounts(line);assert.equal(a.costMinor,25025);assert.equal(a.saleMinor,50050);assert.equal(a.marginMinor,25025);assert.equal(a.grossMarginPercent,50);assert.equal(a.markupPercent,100);
 assert.equal(costingLineAmounts({...line,quantity:'0.1',unitCost:'0.05'}).costMinor,1);
});
test('13 cost types with additive breakdown and totals',()=>{assert.equal(Object.keys(CostTypes).length,13);const b=totalCosting([line,{...line,id:'l2',costType:'PROVISION_RISQUE',quantity:'1',unitCost:'50.00',unitSalePrice:'0'}],'EUR');assert.equal(b.costMinor,30025);assert.equal(b.saleMinor,50050);assert.equal(b.breakdown.PRESTATION,25025);assert.equal(b.breakdown.PROVISION_RISQUE,5000);assert.equal(Object.values(b.breakdown).reduce((a,b)=>a+b,0),b.costMinor);});
test('margin thresholds green35 amber25 redbelow25, unknown unavailable, governance policy versioned',()=>{assert.equal(marginTone(35),'success');assert.equal(marginTone(34.99),'warning');assert.equal(marginTone(25),'warning');assert.equal(marginTone(24.99),'danger');assert.equal(marginTone(null),'neutral');assert.throws(()=>marginTone(35,{version:1,greenFrom:25,amberFrom:35}),/POLICY/);});
test('zero sales gives null ratio, no infinite profitability or fabricated empty margin',()=>{assert.equal(totalCosting([],'EUR').grossMarginPercent,null);assert.equal(costingLineAmounts({...line,unitSalePrice:'0'}).grossMarginPercent,null);assert.equal(costingLineAmounts({...line,unitCost:'0'}).markupPercent,null);});
test('invalid types, negative values, duplicate IDs, excess decimals and oversized money rejected',()=>{
 for(const patch of [{quantity:'-1'},{quantity:'0'},{quantity:'1,2'},{unitCost:'1.999'},{quantity:'NaN'},{costType:'INVALID'},{quantity:'999999999999',unitCost:'999999999999.99'}])assert.throws(()=>costingLineAmounts({...line,...patch} as CostingLine));assert.throws(()=>totalCosting([line,line],'EUR'),/VERSION/);
});
test('version comparison scoped and snapshot independent of later edits',()=>{
 const next={...v,id:'v2',version:2,lines:[{...line,unitSalePrice:'300.20'}]};const d=compareCostingVersions(v,next);assert.equal(d.saleMinor,25000);assert.equal(d.marginMinor,25000);assert.throws(()=>compareCostingVersions(v,{...next,tenantId:'b'}),/SCOPE_DENIED/);
 const assumptions=['Entrées fournies'];const snapshot=economicSnapshot({...v,assumptions},88.89);assumptions[0]='Changed';assert.equal(snapshot.assumptions[0],'Entrées fournies');assert.equal(snapshot.costingVersion,1);assert.equal(snapshot.costMinor,25025);assert.equal(snapshot.gateScore,88.89);
});
