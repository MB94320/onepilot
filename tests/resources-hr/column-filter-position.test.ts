import test from 'node:test';
import assert from 'node:assert/strict';
import {columnFilterPosition} from '../../src/lib/p6-ui/columnFilterPosition.ts';
test('column filter stays inside a narrow viewport near the right edge',()=>{
  const p=columnFilterPosition({left:380,top:200,bottom:223},{width:390,height:844},194);
  assert.equal(p.left+p.width,382);assert.equal(p.top,227);assert.ok(p.maxHeight>=194);
});
test('short table near viewport bottom opens above without clipping Reset',()=>{
  const p=columnFilterPosition({left:300,top:400,bottom:423},{width:1280,height:550},194);
  assert.equal(p.top,202);assert.ok(p.top+194<=400);assert.equal(p.width,224);
});
test('tall filter is internally scrollable on the larger available side',()=>{
  const p=columnFilterPosition({left:30,top:130,bottom:153},{width:320,height:300},500);
  assert.equal(p.top,157);assert.equal(p.maxHeight,135);assert.ok(p.top+p.maxHeight<=292);
});
test('offscreen horizontal anchor cannot put controls outside viewport',()=>{
  const p=columnFilterPosition({left:-95,top:251,bottom:274},{width:220,height:550},194);
  assert.equal(p.left,8);assert.equal(p.width,204);assert.ok(p.top>=8);
});
test('a stale vertical anchor is clamped after layout movement',()=>{
  const p=columnFilterPosition({left:30,top:900,bottom:923},{width:390,height:550},194);
  assert.ok(p.top>=8);assert.ok(p.top+194<=542);
});
