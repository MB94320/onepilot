import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertResourceCollectionComplete} from '../../src/lib/hr/resourceCollection.ts';
test('resource aggregates reject both requested and server-side truncation caps',()=>{
 assert.doesNotThrow(()=>assertResourceCollectionComplete([],5000));
 assert.doesNotThrow(()=>assertResourceCollectionComplete(new Array(999),5000));
 assert.throws(()=>assertResourceCollectionComplete(new Array(1000),5000));
 assert.throws(()=>assertResourceCollectionComplete(new Array(500),500));
 assert.throws(()=>assertResourceCollectionComplete(null));
});
