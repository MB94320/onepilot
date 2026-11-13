import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('checklist revalidation cannot rewrite or silently terminate a canonical action',()=>{
  const entry=readFileSync(new URL('../../src/components/quality/AuditChecklistPanel.tsx',import.meta.url),'utf8');
  assert.match(entry,/QualityTargetAuditPanel as default/);
  assert.doesNotMatch(entry,/LegacyAuditChecklistPanel|createClient|\.upsert\(/);
  const source=readFileSync(new URL('../../src/app/api/organizations/[orgId]/projects/[id]/audits/route.ts',import.meta.url),'utf8');
  const response=source.slice(source.indexOf("input.operation==='response'"));
  assert.match(response,/from\('project_audit_responses'\)\.update\(patch/);
  assert.match(response,/revision:input.revision\+1/);
  assert.doesNotMatch(response,/from\('project_actions'\)|actionPayload|progress_percent:\s*100/);
  const workspace=readFileSync(new URL('../../src/components/quality/QualityTargetAuditPanel.tsx',import.meta.url),'utf8');
  assert.match(workspace,/CanonicalQualityRecordForm/);
  assert.doesNotMatch(workspace,/from\(['"](?:audit_actions|quality_actions|risk_actions)['"]\)/);
  const projection=readFileSync(new URL('../../src/components/platform/OperationalModulePage.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(projection,/\.update\(actionPayload\)/);
});
