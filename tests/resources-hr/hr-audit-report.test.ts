import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createElement, type ComponentType, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import ts from 'typescript';
import { projectHrAuditReport, type HrAuditReportInput } from '../../src/lib/hr/hrAuditReport.ts';
import { renderHrAuditReport } from '../../src/lib/hr/hrAuditReportArtifacts.ts';
import { hrAuditQuestions, hrAuditThemes } from '../../src/lib/hr/hrAuditReference.ts';
import { isHrAuditWeighting } from '../../src/lib/hr/hrAuditWeighting.ts';
import { hrAuditMatrixColumns } from '../../src/lib/hr/hrAuditMatrixReference.ts';
import { createOrganizationAccessGuard, OrganizationAuthorizationError, type PlatformAccessGrant }
  from '../../src/lib/server/authorization/requireOrganizationAccessCore.ts';

const id = 'a1000000-0000-0000-0000-000000000001';
const tenant = 'b1000000-0000-0000-0000-000000000001';
const elsewhere = 'a1000000-0000-0000-0000-000000000002';

function fixture(): HrAuditReportInput {
  return [{
    id,
    number: 'AUD-2026-001',
    title: 'Revue RH de décembre',
    date: '2026-12-12',
    scope: 'Processus RH',
    template: {
      id: 'P6ONE_HR_AUDIT',
      version: 1,
      themes: hrAuditThemes.map(({ id, label }) => ({ id, name: label.fr, name_en: label.en })),
      questions: hrAuditQuestions.map(({ id, themeId, question, criteria, evidenceExamples }, index) => ({
        id, code: id, theme_id: themeId, question_text: question, conformity_criteria: criteria,
        evidence_examples: evidenceExamples, critical: index === 1, weight: 1,
      })),
    },
  }, {
    auditId: id,
    assessment: { total: 40, applicable: 39, answered: 3, nonApplicableCount: 1, provisionalScore: 50, criticalQuestions: 1 },
    responses: [
      { questionId: 'RH-A01', answer: 'yes', revision: 1, score: 100, finding: 'Conforme',
        evidence: 'REF-001', comment: null },
      { questionId: 'RH-A02', answer: 'no', revision: 2, score: 0, finding: 'À corriger',
        evidence: '=1+1', comment: 'Écart ouvert', status: 'reserved' },
      { questionId: 'RH-A03', answer: 'na', revision: 1, score: null, finding: null,
        evidence: null, comment: 'Périmètre hors échantillon' },
    ],
  }];
}

test('the HR report keeps zero, NA and pending distinct with actual compliance, coverage and criticals', () => {
  const report = projectHrAuditReport(...fixture(), id, 'en');
  assert.equal(report.questions.length, 40);
  assert.deepEqual(report.questions[0].answer, 'Compliant');
  assert.deepEqual(report.questions[1].score, 0);
  assert.deepEqual(report.questions[2].answer, 'Not applicable');
  assert.equal(report.questions[3].answer, 'Not assessed');
  assert.equal(report.questions[3].score, null);
  const summary = new Map(report.summary);
  assert.equal(summary.get('Critical gaps'), 1);
  assert.equal(summary.get('Conformity of assessed questions (%)'), 50);
  assert.equal(summary.get('Coverage of applicable questions (%)'), 100 * 2 / 39);
  assert.equal(report.pdf.tables[0].rows.length, 8);
});

const corrective = {
  auditId: id,
  actions: [{
    id: 'a100-act-001', questionId: 'RH-A02', number: 'ACT-2026-001', title: 'Revue de couverture',
    status: 'done', owner: 'Deuxième acteur', dueDate: '2027-01-07', effective: false,
  }],
};

test('both downloadable reports are valid artifacts and workbook evidence stays literal text', async () => {
  const report = projectHrAuditReport(...fixture(), id, 'fr', corrective);
  const bytes = await renderHrAuditReport(report, 'pdf', 'fr');
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getTitle(), 'Rapport d’audit RH');
  assert.ok(pdf.getPageCount() >= 1);
  const xlsx = await import('xlsx');
  const workbook = xlsx.read(await renderHrAuditReport(report, 'xlsx', 'fr'), { type: 'array' });
  assert.deepEqual(workbook.SheetNames, ['Synthèse', 'Questions', 'Révisions et commentaires']);
  const questions = workbook.Sheets.Questions;
  assert.equal(questions['!ref'], 'A1:R41');
  const firstRow = (xlsx.utils.sheet_to_json(questions, { header: 1 }) as string[][])[0];
  assert.deepEqual(firstRow, hrAuditMatrixColumns.map(([fr]) => fr));
  assert.equal(questions.G3.v, '=1+1');
  assert.equal(questions.G3.t, 's');
  assert.equal(questions.G3.f, undefined);
  assert.equal(questions.K3.v, 0);
  assert.equal(questions.K4, undefined);
  assert.equal(questions.K5, undefined);
  assert.equal(questions.N3.v, 'ACT-2026-001 · Revue de couverture');
  assert.equal(questions.O3.v, 'Deuxième acteur');
  assert.match(String(questions.P3.v), /07.*01.*2027/);
  assert.equal(questions.Q3.v, 'Décision non restituée');
  assert.equal(questions.R3.v, 'Sous réserve');
  const history = workbook.Sheets['Révisions et commentaires'];
  assert.equal(history.C3.v, 'Écart ouvert');
  assert.equal(history.D3.v, 2);
});

test('the report rejects mixed audit IDs, duplicate responses and out-of-snapshot responses', () => {
  assert.throws(() => projectHrAuditReport(...fixture(), elsewhere, 'fr'), /SCOPE_MISMATCH/);
  assert.throws(() => projectHrAuditReport(...fixture(), id, 'fr', { ...corrective, auditId: elsewhere }), /SCOPE_MISMATCH/);
  const [header, answers] = fixture();
  answers.responses[1].questionId = answers.responses[0].questionId;
  assert.throws(() => projectHrAuditReport(header, answers, id, 'fr'), /SCOPE_MISMATCH/);
  answers.responses[1].questionId = 'out-of-snapshot';
  assert.throws(() => projectHrAuditReport(header, answers, id, 'fr'), /SCOPE_MISMATCH/);
});

test('export checks explicit QMS scope and exact audit on every download', async () => {
  let grants: PlatformAccessGrant[] = [];
  let simulation = false;
  let aal2 = true;
  let capa = true;
  let rpcCalls = 0;
  const authorization = createOrganizationAccessGuard({
    getVerifiedUser: async () => ({ id: 'actor' }),
    resolveOrganizationId: async () => tenant,
    getMembership: async () => ({ role: 'member', status: 'active' }),
    getPlatformSuperadmin: async () => null,
    getInvitationModuleVeto: async () => false,
    getGrants: async () => grants,
    resourceBelongsToOrganization: async () => false,
    audit: async () => {},
  });
  const deps: Record<string, unknown> = {
    'next/headers': { cookies: async () => ({ has: () => simulation }) },
    'next/server': { NextResponse: Response },
    '@/lib/hr/hrAuditReport': { projectHrAuditReport },
    '@/lib/hr/hrAuditReportArtifacts': { renderHrAuditReport },
    '@/lib/server/authorization/requireOrganizationAccess': {
      OrganizationAuthorizationError, ROLE_SIMULATION_COOKIE: 'preview', requireOrganizationAccess: authorization,
    },
    '@/lib/server/hrAuditTenant': { hrAuditUuid: /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i },
    '@/lib/supabase/server': { createClient: async () => ({
      rpc: async (name: string, scope: { p_tenant: string; p_audit: string }) => {
        rpcCalls++;
        assert.equal(scope.p_tenant, tenant);
        assert.ok(['p6one_hr_audit_read', 'p6one_hr_audit_responses_read', 'p6one_hr_audit_actions_read'].includes(name));
        if (!aal2) return { error: { code: '42501' }, data: null };
        if (scope.p_audit !== id) return { data: null };
        if (name === 'p6one_hr_audit_actions_read') return capa ? { data: corrective } : { error: { code: '42501' }, data: null };
        const [audit, answers] = fixture();
        return { data: name === 'p6one_hr_audit_read' ? audit : answers };
      },
    }) },
  };
  const path = new URL('../../src/app/api/organizations/[orgId]/quality/hr-audits/report/route.ts', import.meta.url);
  const compiled = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const route = {} as Record<'GET' | 'HEAD', (request: Request, context: { params: Promise<{ orgId: string }> }) => Promise<Response>>;
  const requireModule = createRequire(import.meta.url);
  new Function('require', 'exports', compiled)((key: string) => deps[key] ?? requireModule(key), route);
  const request = (method: 'GET' | 'HEAD', auditId = id) => route[method](
    new Request(`https://qa.example/report?id=${auditId}${method === 'GET' ? '&format=xlsx&language=fr' : ''}`, { method }),
    { params: Promise.resolve({ orgId: 'qa' }) },
  );
  assert.equal((await request('GET')).status, 403);
  assert.equal(rpcCalls, 0);
  grants = [{ moduleKey: 'quality', submoduleKeys: ['quality.risks'], canExport: true }];
  assert.equal((await request('HEAD')).status, 403);
  assert.equal(rpcCalls, 0);
  const grant = { moduleKey: 'quality', submoduleKeys: ['quality.audits'], canExport: true };
  grants = [grant];
  assert.equal((await request('HEAD')).status, 204);
  const exported = await request('GET');
  assert.equal(exported.status, 200);
  assert.equal(exported.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(exported.headers.get('X-Audit-Id'), id);
  assert.equal(exported.headers.get('Content-Disposition'), 'attachment; filename="p6one-audit-rh-AUD-2026-001.xlsx"');
  assert.equal((await request('GET', elsewhere)).status, 404);

  capa = false;
  const withoutActions = await request('GET');
  assert.equal(withoutActions.status, 200);
  const xlsx = await import('xlsx');
  const redacted = xlsx.read(await withoutActions.arrayBuffer(), { type: 'array' }).Sheets.Questions;
  assert.equal(redacted.N3.v, 'Données indisponibles');
  assert.equal(redacted.O3.v, 'Données indisponibles');
  assert.equal(redacted.G3.v, '=1+1');
  capa = true;

  aal2 = false;
  assert.equal((await request('GET')).status, 403);
  aal2 = true;
  simulation = true;
  assert.equal((await request('GET')).status, 403);
  simulation = false;
  grants = [grant, { ...grant, effect: 'deny' }];
  assert.equal((await request('GET')).status, 403);
});

test('weighted reports identify their sealed configuration separately from the V1 questionnaire', () => {
  const [header, answers] = fixture();
  header.template.questions[0].weight = 3;
  header.template.weighting = { id, revision: 1, referenceVersion: 1, overrides: { 'RH-A01': 3 } };
  answers.assessment.provisionalScore = 75;
  let summary = new Map(projectHrAuditReport(header, answers, id, 'en').summary);
  assert.equal(summary.get('Frozen reference'), 'V1');
  assert.equal(summary.get('Frozen weighting configuration'), 'AUD-2026-001 · W1');
  assert.equal(summary.get('Conformity of assessed questions (%)'), 75);
  summary = new Map(projectHrAuditReport(...fixture(), id, 'en').summary);
  assert.equal(summary.has('Frozen weighting configuration'), false);
  assert.throws(() => projectHrAuditReport({ ...header,
    template: { ...header.template, weighting: { ...header.template.weighting!, id: elsewhere } },
  }, answers, id, 'fr'), /SCOPE_MISMATCH/);
});

test('weighting input permits canonical codes and integers from one to three', () => {
  assert.ok(isHrAuditWeighting({}));
  assert.ok(isHrAuditWeighting({ 'RH-A01': 1, 'RH-A02': 2, 'RH-A40': 3 }));
  for (const invalid of [null, [], { 'RH-A01': '2' }, { 'RH-A01': 1.5 }, { 'RH-A41': 1 }, { 'RH-A02': 4 }]) {
    assert.equal(isHrAuditWeighting(invalid), false);
  }
});

test('the audit export explains confirmed denial without presenting a download button', async () => {
  const path = new URL('../../src/components/hr/HrAuditReportActions.tsx', import.meta.url);
  const compiled = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const requireModule = createRequire(import.meta.url);
  let cap: { data?: boolean; isError?: boolean } = { data: false };
  let check: (() => Promise<boolean>) | undefined;
  const deps: Record<string, unknown> = {
    '@tanstack/react-query': { useQuery: (options: { queryFn: (context: { signal: AbortSignal }) => Promise<boolean> }) => { check = () => options.queryFn({ signal: new AbortController().signal }); return cap; } },
    '@/components/p6/P6Primitives': {
      P6Button: ({ children }: { children: ReactNode }) => createElement('button', null, children),
      P6CoverageNotice: ({ children }: { children: ReactNode }) => createElement('p', { role: 'alert' }, children),
    },
    '@/components/p6/useP6ExportScope': { useP6ExportScope: () => ({ key: 'test' }) },
  };
  const exports = {} as { default: ComponentType<{ endpoint: string; auditId: string; english: boolean }> };
  new Function('require', 'exports', compiled)((key: string) => deps[key] ?? requireModule(key), exports);
  const view = (english: boolean) => renderToStaticMarkup(createElement(exports.default, { endpoint: '/audit', auditId: id, english }));
  assert.match(view(false), /droit de restitution Qualité/);
  assert.match(view(true), /Quality export permission/);
  assert.doesNotMatch(view(false), /<button/);
  cap = { data: true };
  assert.match(view(false), /<button[^>]*>.*Rapport PDF/);
  assert.match(view(false), /Classeur Excel/);

  const nativeFetch = globalThis.fetch;
  try {
    let code = 403;
    globalThis.fetch = async (_url, input) => {
      assert.equal(input?.method, 'HEAD');
      return new Response(null, { status: code });
    };
    assert.equal(await check?.(), false);
    code = 204;
    assert.equal(await check?.(), true);
    for (const invalid of [200, 401, 404, 503]) {
      code = invalid;
      await assert.rejects(check!, /HR_AUDIT_EXPORT_ACCESS_UNAVAILABLE/);
    }
  } finally { globalThis.fetch = nativeFetch; }
});
