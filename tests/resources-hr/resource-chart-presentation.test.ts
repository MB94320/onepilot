import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceChartSummary} from '../../src/lib/hr/resourceChartSummary.ts';
import {p6CopyDataText} from '../../src/lib/p6-ui/copyData.ts';

test('large workload charts keep bounded extrema and missing values without averaging percentages',()=>{
 const data=Array.from({length:120},(_,i)=>({name:`Week ${i}`,hours:i===0?null:i,percent:i===119?null:i/2}));
 const summary=resourceChartSummary({type:'line',nameKey:'name',data,series:[{key:'hours',label:'Capacity',color:'#111',unit:'h'},{key:'percent',label:'Occupation',color:'#222',unit:'%'}]});
 assert.equal(summary.kind,'series');if(summary.kind!=='series')return;
 assert.equal(summary.items.length,2);assert.equal(summary.points,120);
 assert.deepEqual(summary.items[0].minimum,{name:'Week 1',value:1});assert.deepEqual(summary.items[0].maximum,{name:'Week 119',value:119});
 assert.equal(summary.items[0].missing,1);assert.equal(summary.items[1].unit,'%');assert.equal(summary.items[1].minimum?.value,0);
 assert.deepEqual(summary.items[0].last,{name:'Week 119',value:119});
 assert.equal(Object.hasOwn(summary.items[1],'average'),false);
});

test('bounded donut percentages use the entire source and stay unavailable if one source is unknown',()=>{
 const config={type:'donut',nameKey:'name',data:Array.from({length:10},(_,i)=>({name:`Category ${i}`,count:1 as number|null})),series:[{key:'count',label:'Count',color:'#111'}]};
 const summary=resourceChartSummary(config);assert.equal(summary.kind,'donut');if(summary.kind!=='donut')return;
 assert.equal(summary.items.length,6);assert.equal(summary.omitted,4);assert.equal(summary.total,10);assert.equal(summary.items[0].percentage,10);
 config.data[9].count=null;const incomplete=resourceChartSummary(config);assert.equal(incomplete.kind,'donut');if(incomplete.kind==='donut'){assert.equal(incomplete.total,null);assert.ok(incomplete.items.every(row=>row.percentage===null));}
});

test('data copy includes only declared data, retains explicit zero and neutralizes spreadsheet formulas',()=>{
 const result=p6CopyDataText([{zero:0,negative:-3,missing:null,formula:'=HYPERLINK("https://invalid")',secret:'PRIVATE-HIDDEN'}],[{label:'Zero',value:r=>r.zero},{label:'Negative',value:r=>r.negative},{label:'Missing',value:r=>r.missing},{label:'Text',value:r=>r.formula}]);
 assert.match(result,/\n0\t-3\tNon renseigné\t/);assert.doesNotMatch(result,/PRIVATE-HIDDEN/);assert.match(result,/"\t=HYPERLINK/);
});
