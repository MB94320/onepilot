import test from 'node:test';
import assert from 'node:assert/strict';
import {p6ChartValue,p6CountAxis} from '../../src/lib/p6-ui/chartStyle.ts';

test('chart tooltip money, percent and count preserve numeric business values',()=>{
  assert.match(p6ChartValue(125000,'€').replace(/\s/g,' '),/125 000.*€/);
  assert.equal(p6ChartValue(20.4,'%').replace(/\s/g,' '),'20,4 %');
  assert.equal(p6CountAxis(12),'12 opportunités');
  assert.match(p6ChartValue(0,'€'),/0.*€/);
});

test('missing and nonnumeric chart values are never silently converted to zero',()=>{
  for(const value of [null,undefined,'',NaN,Infinity,'125000']) assert.equal(p6ChartValue(value,'€'),'Non renseigné');
});
