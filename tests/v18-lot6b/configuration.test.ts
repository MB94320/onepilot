import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=(file:string)=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
test('configuration read-model is explicit admin-only and numbering is confined to its tenant',()=>{
 const sql=read('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql');assert.match(sql,/IF public.p6one_authorize\(p_tenant,'admin','ADMIN'\) THEN/);assert.match(sql,/c.organization_id=p_tenant AND c.entity_type=s.entity/);assert.match(sql,/p.organization_id=p_tenant AND p.entity_type=s.entity/);assert.match(sql,/'canPublishTemplate',public.is_platform_superadmin\(\)/);assert.match(sql,/'configuration',configuration/);
});
test('configuration uses Golden forms and commands, never a fake save or direct table write',()=>{
 const ui=read('src/components/p6/P6BusinessConfiguration.tsx');assert.match(ui,/P6DataTable/);assert.match(ui,/P6BusinessForm dirty=\{dirty\}/);assert.match(ui,/command\('CONFIGURE_NUMBERING',null/);assert.match(ui,/command\('PUBLISH_GATE_TEMPLATE',null/);assert.match(ui,/evaluateGate\(criteria,\[\]/);assert.match(ui,/p.started\?null/);assert.match(ui,/configuration.canPublishTemplate\?/);assert.doesNotMatch(ui,/\.from\(|\.rpc\(|localStorage/);
});
test('versioned template and numbering configuration do not add a navigation level',()=>{
 const ui=read('src/components/p6/P6BusinessWorkspace.tsx');assert.match(ui,/actions=\{m\?\.configuration&&<P6Button variant="secondary" onClick=\{\(\)=>setConfigure\(true\)\}/);assert.match(ui,/configure&&m\?\.configuration&&<P6BusinessConfiguration/);assert.doesNotMatch(ui,/key:'configuration'/);
});
