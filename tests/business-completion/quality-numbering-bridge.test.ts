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
  'src/components/projects/ProjectDeliverableCreateForm.tsx',
 ])assert.match(read(path),/rpc\('next_project_code'/);
 const form=read('src/components/projects/ProjectDeliverableCreateForm.tsx');
 assert.match(form,/const code=useRef\(''\)/);
 assert.match(form,/if\(!code\.current\)\{\s*const result=await createClient\(\)\.rpc\('next_project_code',\{target_organization_id:orgId,[^\n]+code_prefix:'DEL'\}\);[\s\S]+?code\.current=result\.data;\s*\}/);
 assert.match(form,/patch:\{\.\.\.draft,name:draft\.name\.trim\(\),code:code\.current,/);
 assert.equal((form.match(/code\.current=/g)??[]).length,1);
 assert.doesNotMatch(form,/onChange=\{[^}\n]*?(?:setCode|code\.current)/);
});
