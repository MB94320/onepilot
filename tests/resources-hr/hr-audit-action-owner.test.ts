import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import ts from 'typescript';
import { sameOriginBusinessRequest } from '../../src/lib/business/requestSecurity.ts';

const tenant = 'bbb00000-0000-0000-0000-000000000001';
const audit = 'ccc00000-0000-0000-0000-000000000001';
const action = 'eee00000-0000-0000-0000-000000000001';
const person = 'fff00000-0000-0000-0000-000000000001';
const firstRevision = '2026-12-12T10:00:00.123456+00:00';
const nextRevision = '2026-12-12T10:00:01.123456+00:00';

test('ACT assignment searches, persists the exact owner and re-reads through the public route contract', async () => {
  let allowed = true;
  let revision = firstRevision;
  let assignee: string | null = null;
  let writes = 0;
  let databaseCalls = 0;
  const actors = [{ id: person, name: 'Alice SYNTHETIQUE', reference: 'EMP-000014' }];
  const deps: Record<string, unknown> = {
    'next/server': { NextResponse: Response },
    '@/lib/business/requestSecurity': { sameOriginBusinessRequest },
    '@/lib/server/hrAuditTenant': {
      hrAuditUuid: /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i,
      resolveHrAuditTenant: async (_db: unknown, reference: string) => reference === 'nexa' ? tenant : null,
    },
    '@/lib/supabase/server': { createClient: async () => ({
      rpc: async (name: string, values: Record<string, unknown>) => {
        databaseCalls++;
        assert.equal(values.p_tenant, tenant);
        assert.equal(values.p_audit, audit);
        assert.equal(values.p_action, action);
        if (!allowed) return { error: { code: '42501' }, data: null };
        if (name === 'p6one_hr_audit_action_owner_choices') {
          return { data: {
            actionId: action, updatedAt: revision, ownerId: assignee, ownerName: assignee ? actors[0].name : null,
            people: String(values.p_search).length >= 2 ? actors : [],
          } };
        }
        assert.equal(name, 'p6one_hr_audit_action_assign');
        assert.equal(values.p_owner, person);
        if (values.p_expected_updated_at !== revision) return { error: { code: '40001' }, data: null };
        assignee = person;
        revision = nextRevision;
        writes++;
        return { data: { actionId: action, updatedAt: revision, ownerId: assignee, ownerName: actors[0].name } };
      },
    }) },
  };
  const path = new URL('../../src/app/api/organizations/[orgId]/quality/hr-audits/actions/owner/route.ts', import.meta.url);
  const compiled = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const route = {} as Record<'GET' | 'POST', (request: Request, context: { params: Promise<{orgId:string}> }) => Promise<Response>>;
  const requireModule = createRequire(import.meta.url);
  new Function('require', 'exports', compiled)((key: string) => deps[key] ?? requireModule(key), route);

  const context = { params: Promise.resolve({ orgId: 'nexa' }) };
  const url = `https://qa.example/api/actions/owner?${new URLSearchParams({ id: audit, action })}`;
  function write(updatedAt: string, origin = 'https://qa.example', addition = {}) {
    return route.POST(new Request(url, { method: 'POST', headers: {
      Origin: origin, 'Content-Type': 'application/json',
    }, body: JSON.stringify({ ownerId: person, updatedAt, ...addition }) }), context);
  }
  const initial = await route.GET(new Request(url), context);
  assert.equal(initial.status, 200);
  assert.equal(initial.headers.get('Cache-Control'), 'private, no-store');
  assert.equal((await initial.json()).updatedAt, firstRevision);

  const candidates = await route.GET(new Request(url + '&search=Alice'), context);
  assert.deepEqual((await candidates.json()).people, actors);
  const before = databaseCalls;
  assert.equal((await write(firstRevision, 'https://other.example')).status, 403);
  assert.equal((await write(firstRevision, 'https://qa.example', { ownerName: 'Forged name' })).status, 400);
  assert.equal(databaseCalls, before);

  const saved = await write(firstRevision);
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).updatedAt, nextRevision);
  assert.equal(writes, 1);
  assert.equal((await write(firstRevision)).status, 409);
  assert.equal((await (await route.GET(new Request(url), context)).json()).ownerName, actors[0].name);

  allowed = false;
  assert.equal((await route.GET(new Request(url + '&search=Alice'), context)).status, 403);
  assert.equal((await write(nextRevision)).status, 403);
  assert.equal(writes, 1);
});
