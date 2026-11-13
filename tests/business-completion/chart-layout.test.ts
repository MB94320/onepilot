import {test} from 'node:test';
import assert from 'node:assert/strict';
import {horizontalChartLayout} from '../../src/lib/p6-ui/chartLayout.ts';
test('desktop fullscreen fits 18 themes without avoidable scrolling',()=>{
 for(const available of [720,860]){const layout=horizontalChartLayout(18,available,true);assert.equal(layout.height,available);assert.equal(layout.scrollRequired,false);}
 assert.equal(horizontalChartLayout(4,720,true).height,720);
});
test('small viewports preserve readable category rows rather than compress labels',()=>{
 const mobile=horizontalChartLayout(18,470,true);assert.equal(mobile.height,622);assert.equal(mobile.scrollRequired,true);
 assert.equal(horizontalChartLayout(18,0,false).height,766);
});

test('normal charts keep all category labels while removing legacy vertical padding',()=>{
 const normal=horizontalChartLayout(18,0,false);
 assert.ok(normal.height<800);assert.ok((normal.height-46)/18>=40);
});
