import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceReviewCanAdvance,resourceReviewReceiptMatches} from '../../src/lib/hr/resourceReviewReceipt.ts';

const id='review';
const identity={id,organizationId:'nexa',expectedVersion:'2026-12-01T10:00:00.123400+00:00',previousStatus:'sent_to_manager'};
const values={employee_id:'person',review_year:2026,status:'manager_approved',objective_count:2,completed_objective_count:0,
 global_rating:null,review_details:{structured_goals:[{id:'objective',target_value:0,title:'Version exacte',action_id:'canonical-action'}]}};
const stored={...values,id,organization_id:'nexa',updated_at:'2026-12-01T10:00:00.123401+00:00',
 sent_to_manager_at:'2026-12-01T08:15:00Z',manager_validated_at:'2026-12-01T10:00:00.123401Z',
 review_details:{manager_validation:true,structured_goals:[{action_id:'canonical-action',title:'Version exacte',id:'objective',target_value:0}]}};

test('a UUID and a fresh exact read confirm objectifs and a manager decision with explicit zero',()=>{
 assert.equal(resourceReviewReceiptMatches(identity,values,id,stored),true);
 assert.equal(resourceReviewReceiptMatches(identity,values,null,stored),false);
 assert.equal(resourceReviewReceiptMatches(identity,values,id,{...stored,organization_id:'other'}),false);
 assert.equal(resourceReviewReceiptMatches(identity,values,id,{...stored,employee_id:'other'}),false);
 assert.equal(resourceReviewReceiptMatches(identity,values,id,{...stored,updated_at:identity.expectedVersion}),false);
 assert.equal(resourceReviewReceiptMatches(identity,values,id,{...stored,manager_validated_at:null}),false);
 assert.equal(resourceReviewReceiptMatches(identity,values,id,{...stored,completed_objective_count:null}),false);
 assert.equal(resourceReviewReceiptMatches(identity,values,id,{...stored,review_details:{structured_goals:[]}}),false);
});

test('the selector offers manager and HR transitions under their existing distinct capabilities',()=>{
 const writer={canValidate:false,canApprove:false};
 const manager={...writer,canValidate:true};
 const hr={...writer,canApprove:true};
 assert.equal(resourceReviewCanAdvance('in_progress',writer),'sent_to_manager');
 assert.equal(resourceReviewCanAdvance('sent_to_manager',writer),null);
 assert.equal(resourceReviewCanAdvance('sent_to_manager',manager),'manager_approved');
 assert.equal(resourceReviewCanAdvance('manager_approved',manager),null);
 assert.equal(resourceReviewCanAdvance('manager_approved',hr),'hr_provisional');
 assert.equal(resourceReviewCanAdvance('hr_provisional',hr),'completed');
});
