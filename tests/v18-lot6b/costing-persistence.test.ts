import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {businessCommandModules,validateBusinessCommand} from '../../src/lib/business/command.ts';
test('costing commands use Commerce authority only and reject client tenant substitution',()=>{
 for(const operation of ['CREATE_COSTING_VERSION','PUBLISH_COSTING_VERSION'] as const){
  assert.deepEqual(businessCommandModules(operation,{}),['commerce']);
  const body={operation,reason:'Dossier économique',requestId:'f5700000-0000-4000-8000-000000000001',targetId:'f5700000-0000-4000-8000-000000000002',payload:{}};
  assert.equal(validateBusinessCommand(body).operation,operation);assert.throws(()=>validateBusinessCommand({...body,tenantId:'foreign'}),/VALIDATION_ERROR/);
 }
});
test('targeted costing UI uses server detail and immutable commands rather than local success',()=>{
 const sheet=readFileSync('src/components/p6/P6CostingSheet.tsx','utf8'),route=readFileSync('src/app/api/organizations/[orgId]/business/route.ts','utf8'),sql=readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql','utf8');
 assert.match(sheet,/P6DataTable/);assert.match(sheet,/costingLineAmounts/);assert.match(sheet,/CREATE_COSTING_VERSION/);assert.match(sheet,/PUBLISH_COSTING_VERSION/);assert.match(sheet,/await query.refetch\(\)/);assert.match(route,/p6_costing_detail/);assert.match(sql,/quote_id=p_quote ORDER BY cv.version DESC LIMIT 10 OFFSET p_offset/);assert.match(sql,/q.id IS NULL THEN RAISE EXCEPTION 'TENANT_DENIED'/);
});
test('margin governance requires Admin and versions policies without rewriting subscribed costing',()=>{
 assert.deepEqual(businessCommandModules('CONFIGURE_MARGIN_POLICY',{}),['admin']);
 const sql=readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql','utf8');assert.match(sql,/CREATE TABLE p6one_delivery.margin_policies/);assert.match(sql,/PUBLISH_GATE_TEMPLATE','CONFIGURE_MARGIN_POLICY'\) THEN PERFORM p6one_delivery.guard\(p_tenant,'admin','ADMIN'\)/);assert.match(sql,/costing_totals,p6one_delivery.margin_policy\(p_tenant\),coalesce\(p_payload->'commercialTerms','\{\}'\),auth.uid\(\)/);assert.match(sql,/lot6b_margin_policy_immutable/);
});
test('creating a costing version from history returns to the recent page, while publication stays on its page',()=>{
 const sheet=readFileSync('src/components/p6/P6CostingSheet.tsx','utf8');
 assert.match(sheet,/queryKey:\[\.\.\.costingQueryKey,offset\]/);
 assert.match(sheet,/async function saveVersion\(\)\{[\s\S]*?await command\('CREATE_COSTING_VERSION'[\s\S]*?invalidateQueries\(\{queryKey:costingQueryKey,refetchType:'none'\}\);\s*setOffset\(0\);\s*setVersionId\(saved\.id\);\s*setEditing\(false\);\s*if\(offset===0\)await query\.refetch\(\);/);
 assert.match(sheet,/selected=versionId\?data\?\.versions\.find\(v=>v\.id===versionId\):data\?\.versions\[0\]/);
 assert.match(sheet,/onSave=\{saveVersion\}/);
 assert.match(sheet,/await command\('PUBLISH_COSTING_VERSION',publishing\.id,\{\},reason\);await query\.refetch\(\);/);
});
test('local SQL economic versions preserve canonical quote, server cents, immutability and audit',()=>{
 const sql=readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql','utf8'),rollback=readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_ROLLBACK.sql','utf8');
 assert.match(sql,/CREATE TABLE p6one_delivery\.costing_versions/);assert.match(sql,/quote_id uuid NOT NULL REFERENCES public\.commercial_documents/);assert.match(sql,/UNIQUE\(organization_id,quote_id,version\)/);
 assert.match(sql,/round\(q\*\(l->>'unitCost'\)::numeric\*100\)/);assert.match(sql,/STALE_COSTING_VERSION/);assert.match(sql,/COSTING_QUOTE_AMOUNT_MISMATCH/);assert.match(sql,/IMMUTABLE_COSTING_CREATE_NEW_VERSION/);
 assert.match(sql,/WHEN cv\.id IS NOT NULL THEN 'costing_version'/);assert.match(sql,/p_operation IN \('ACCEPT_QUOTE','PUBLISH_COSTING_VERSION','PUBLISH_ORDER_VERSION','RECORD_DELIVERABLE_DECISION'\) THEN 'APPROVE'/);
 assert.match(rollback,/EXISTS\(SELECT 1 FROM p6one_delivery\.costing_versions\)/);assert.match(sql,/REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_delivery FROM PUBLIC,anon,authenticated/);
});
