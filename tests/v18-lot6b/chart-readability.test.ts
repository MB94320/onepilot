import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {p6MoneyAxis,p6PercentAxis,p6ChartAxis,p6ChartTooltip} from '../../src/lib/p6-ui/chartStyle.ts';
const read=(file:string)=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
test('shared chart styles follow Golden theme tokens and show the real axis units',()=>{assert.equal(p6ChartAxis.tick.fill,'var(--p6-table-text)');assert.equal(p6ChartTooltip.contentStyle.background,'var(--p6-table-background)');assert.match(p6MoneyAxis(685000),/€/);assert.match(p6PercentAxis(80),/80.*%/);});
test('canonical Commerce charts use shared axes/grid/tooltip and do not overlap a unit label with ticks',()=>{
 const cockpit=read('src/components/p6/P6CommerceCockpit.tsx');
 const forecast=read('src/components/commerce/CommercialForecastPage.tsx');
 for(const source of [cockpit,forecast]){
  assert.match(source,/data-p6-chart-theme/);
  assert.match(source,/CartesianGrid \{\.\.\.p6ChartGrid\}/);
  assert.doesNotMatch(source,/position:'insideTopLeft'/);
 }
 assert.match(cockpit,/YAxis \{\.\.\.p6ChartAxis\}/);
 assert.match(cockpit,/tickFormatter=\{money\}/);
 assert.match(cockpit,/Tooltip \{\.\.\.p6ChartTooltip\}/);
 assert.match(forecast,/<P6ChartXAxis dataKey="month"/);
 assert.match(forecast,/<P6ChartYAxis/);
 assert.match(forecast,/<P6ChartTooltip/);
 assert.match(forecast,/unit: "€"/);
 const common=read('src/components/p6/P6ChartFormatting.tsx');
 assert.match(common,/<YAxis \{\.\.\.p6ChartAxis\}/);
 assert.match(common,/<Tooltip \{\.\.\.p6ChartTooltip\}/);
 assert.match(common,/formatP6Currency\(value,\{locale\}\)/);
});
