import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('Quality delegates deliverable creation and editing to the canonical Project forms',()=>{
 const source=readFileSync('src/components/quality/QualityDeliverableContext.tsx','utf8');
 assert.match(source,/<ProjectDeliverableCreateForm orgId=\{organizationId\}/);
 assert.match(source,/<ProjectEntityForm table="project_deliverables"/);
 assert.match(source,/canWrite&&data\.staffing\.canWrite/);
 assert.match(source,/eq\('organization_id',organizationId\)/);
 assert.match(source,/projects\/workflow\?section=deliveries/);
 assert.doesNotMatch(source,/\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
});

test('direct editing cannot replace delivery controls, transmission or client decisions',()=>{
 const source=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(source,/deliveryControlled=new Set<string>\(DELIVERY_WORKFLOW_FIELDS\)/);
 assert.match(source,/deliveryControlled\.has\(item\.key\)/);
 assert.match(source,/if\(item\.readonly\|\|/);
});
