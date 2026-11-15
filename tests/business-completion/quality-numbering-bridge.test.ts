import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const read=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
const migration=read('supabase/migrations/20261016133608_p6one_quality_numbering_canonical_bridge.sql');
test('Quality bridge is forward-only and preserves authority and unrelated numbering',()=>{
 assert.match(migration,/membership guard above remains authoritative/);
 assert.match(migration,/IF p_entity NOT IN \('audit','risk','ncr','deliverable'\)/);
 assert.match(migration,/greatest\(p6one_delivery\.counters\.counter,consumed\)\+1/);
 assert.match(migration,/sequence_kind=ANY\(legacy_kinds\)/);
 assert.match(migration,/organization_id=\$1/);
 assert.doesNotMatch(migration,/\b(?:GRANT|REVOKE|CREATE POLICY|ALTER ROLE|UPDATE public\.project_|DELETE FROM)\b/i);
 assert.equal((migration.match(/pg_advisory_xact_lock\(hashtextextended\('quality-number:/g)??[]).length,2);
});
test('existing canonical create entrypoints flow through the bridged RPC without reference editing',()=>{
 for(const path of [
  'src/app/api/organizations/[orgId]/projects/[id]/audits/route.ts',
  'src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts',
  'src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts',
 ])assert.match(read(path),/rpc\('next_project_code'/);
 const form=read('src/components/projects/ProjectDeliverableCreateForm.tsx');
 assert.doesNotMatch(form,/rpc\('next_project_code'/);
 assert.match(form,/createPlanningRecord\(orgId,projectId,planningDeliverableCreation\(id,attempt\.draft\)\)/);
 const route=read('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts');
 assert.match(route,/const codePrefix=input\.table==='project_milestones'\?'J':'DEL'/);
 assert.match(route,/requireProjectEditAccess\(orgId,id\)[\s\S]+planningDateOutsideProject[\s\S]+PLANNING_REFERENCE_SCOPE_MISMATCH[\s\S]+if\(existing\.data\)return verifyReplay\(existing\.data\);[\s\S]+rpc\('next_project_code',\{target_organization_id:access\.organizationId,target_year:year,code_prefix:codePrefix\}/);
 assert.doesNotMatch(form,/onChange=\{[^}\n]*?(?:setCode|code\.current)/);
});
