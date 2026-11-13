import {test} from 'node:test';
import assert from 'node:assert/strict';
import {progressPresentation} from '../../src/lib/projects/progressPresentation.ts';
test('WBS measured decimal precision remains visible, including 37,375 percent',()=>{
 assert.deepEqual(progressPresentation(37.375),{value:37.375,label:'37,375 %'});
 assert.equal(progressPresentation(0)?.label,'0 %');
 assert.equal(progressPresentation(100)?.label,'100 %');
 assert.equal(progressPresentation(12.123456)?.label,'12,123456 %');
});
test('missing or non-finite progress is not presented as zero',()=>{
 for(const value of [null,undefined,NaN,Infinity])assert.equal(progressPresentation(value),null);
});
