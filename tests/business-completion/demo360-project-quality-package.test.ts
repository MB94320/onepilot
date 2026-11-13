import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {demo360ProjectQualityPackage} from '../../scripts/p6one-demo360-project-quality-package.mjs';

const sha256 = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');

test('the local project quality package contains only verified canonical source fragments', () => {
 const packet = demo360ProjectQualityPackage();
 assert.equal(packet.fragments.length, 13);
 assert.equal(sha256(packet.sql), packet.sha256);
 for (const fragment of packet.fragments) {
  const bytes = readFileSync(new URL(`../../docs/p6one-v18/candidates/${fragment.file}`, import.meta.url));
  assert.equal(sha256(bytes), fragment.sourceSha256);
  const exact = bytes.toString('utf8').split(/\r?\n/).slice(fragment.first - 1, fragment.last).join('\n') + '\n';
  assert.equal(sha256(exact), fragment.sha256);
  assert.ok(packet.sql.includes(exact));
 }
 assert.ok(packet.sql.indexOf('CREATE FUNCTION p6one_delivery.target_guard') < packet.sql.indexOf('DO $preflight$'));
 assert.match(packet.sql, /to_regprocedure\('public.p6one_authorization_decision\(uuid,text,text,text,uuid\)'\) IS NULL/);
 assert.match(packet.sql, /ALTER TABLE public.project_deliverables ADD COLUMN internal_validation_status/);
});

test('staged projections contain no grant, policy, command or outer transaction', () => {
 const {sql} = demo360ProjectQualityPackage();
 assert.doesNotMatch(sql, /^(?:GRANT|CREATE POLICY|INSERT INTO|UPDATE|DELETE FROM|COMMIT;|ROLLBACK;)/m);
 assert.doesNotMatch(sql, /^CREATE(?: OR REPLACE)? FUNCTION [^\n]+_command\(/m);
 for (const table of ['gate_templates','gate_reviews','delivery_policies','business_requirements','project_governance_versions']) {
  assert.ok(sql.includes(`ALTER TABLE p6one_delivery.${table} ENABLE ROW LEVEL SECURITY;`), table);
 }
 assert.match(sql, /REVOKE ALL ON ALL TABLES IN SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role/);
 assert.match(sql, /REVOKE ALL ON ALL SEQUENCES IN SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role/);
 assert.match(sql, /REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role/);
 assert.match(sql, /REVOKE ALL ON SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role/);
 assert.match(sql, /REVOKE ALL ON FUNCTION public.p6_project_record_detail\(uuid,uuid\), public.p6_project_requirement_detail\(uuid,uuid\) FROM PUBLIC, anon, authenticated, service_role/);
});
