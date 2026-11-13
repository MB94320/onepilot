import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceReviewMetrics,resourceTalentAlerts} from '../../src/lib/hr/resourceTalentMetrics.ts';
test('review achievement is weighted and uses only completed server evidence',()=>{
 const proof={status:'completed',completed_at:'date',manager_validated_at:'date',hr_validated_at:'date'};
 const result=resourceReviewMetrics([{...proof,objective_count:1,completed_objective_count:1},{...proof,objective_count:9,completed_objective_count:0},{status:'completed',objective_count:100,completed_objective_count:100}]);
 assert.equal(result.objectives,10);assert.equal(result.completed,2);assert.equal(resourceReviewMetrics([]).objectives,null);assert.equal(resourceReviewMetrics([{...proof,objective_count:0,completed_objective_count:0}]).objectives,null);
});
test('talent alerts never infer quality or coverage from unknown data',()=>{
 assert.deepEqual(resourceTalentAlerts('skills',[{current_level:2,gap:null,validation_status:'declared'}],'2026-10-23'),[]);
 assert.equal(resourceTalentAlerts('skills',[{current_level:null,gap:2,validation_status:'expired'}],'2026-10-23').length,3);
 assert.equal(resourceTalentAlerts('reviews',[{manager_employee_id:'canonical',interview_date:'2026-10-24',status:'in_progress'}],'2026-10-23').length,0);
 assert.equal(resourceTalentAlerts('reviews',[{status:'completed'}],'2026-10-23').length,2);
});
