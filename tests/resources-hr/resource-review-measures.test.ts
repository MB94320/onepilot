import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceReviewCompletedInput,resourceReviewMeasures} from '../../src/lib/hr/resourceReviewMeasures.ts';
test('review defaults are unavailable until a server manager validation, with explicit zero preserved',()=>{
 const values={objective_count:4,completed_objective_count:0,global_rating:0};
 assert.deepEqual(resourceReviewMeasures(values),{completed:null,achievement:null,rating:null});
 assert.deepEqual(resourceReviewMeasures({...values,manager_validated_at:'invalid'}),{completed:null,achievement:null,rating:null});
 assert.deepEqual(resourceReviewMeasures({...values,manager_validated_at:'2026-10-25T12:00:00Z'}),{completed:0,achievement:0,rating:0});
});
test('review ratios reject missing, incoherent and zero denominators without inventing a measure',()=>{
 const stamp={manager_validated_at:'2026-10-25T12:00:00Z'};
 assert.deepEqual(resourceReviewMeasures({...stamp,objective_count:0,completed_objective_count:0}),{completed:0,achievement:null,rating:null});
 assert.equal(resourceReviewMeasures({...stamp,objective_count:3,completed_objective_count:2}).achievement,66.7);
 assert.equal(resourceReviewMeasures({...stamp,objective_count:3,completed_objective_count:4}).completed,null);
 assert.equal(resourceReviewMeasures({...stamp,objective_count:4,completed_objective_count:null}).achievement,null);
});
test('review preparation never asks the collaborator to fabricate a manager zero',()=>{
 assert.equal(resourceReviewCompletedInput(), '');
 assert.equal(resourceReviewCompletedInput({completed_objective_count:0}), '');
 assert.equal(resourceReviewCompletedInput({completed_objective_count:2}), '2');
 assert.equal(resourceReviewCompletedInput({completed_objective_count:0,manager_validated_at:'2026-10-25T12:00:00Z'}), '0');
});
