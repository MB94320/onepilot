import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { projectHrAuditReport, type HrAuditReportInput, type HrAuditReportActions } from '@/lib/hr/hrAuditReport';
import { renderHrAuditReport } from '@/lib/hr/hrAuditReportArtifacts';
import { OrganizationAuthorizationError, requireOrganizationAccess, ROLE_SIMULATION_COOKIE } from '@/lib/server/authorization/requireOrganizationAccess';
import { hrAuditUuid } from '@/lib/server/hrAuditTenant';
import { createClient } from '@/lib/supabase/server';

const noStore = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const excelMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
type Context = { params: Promise<{ orgId: string }> };

function scope(request: Request, capability: boolean) {
  const values = new URL(request.url).searchParams;
  const ids = values.getAll('id');
  const formats = values.getAll('format');
  const languages = values.getAll('language');
  const auditId = (ids[0] ?? '').toLowerCase();
  if (ids.length !== 1 || !hrAuditUuid.test(auditId)) return null;
  if (capability) return values.size === 1 ? { auditId } : null;
  const format = formats[0];
  const language = languages[0];
  if (values.size !== 3 || formats.length !== 1 || languages.length !== 1
    || format !== 'pdf' && format !== 'xlsx' || language !== 'fr' && language !== 'en') return null;
  return { auditId, format, language } as const;
}

async function guard(context: Context) {
  if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return null;
  return requireOrganizationAccess({
    orgId: (await context.params).orgId,
    module: 'quality',
    submodule: 'quality.audits',
    action: 'export',
    requireMembership: true,
    authorizeMembershipRoles: false,
    allowPlatformSuperadmin: false,
  });
}

function failure(status: number) {
  return NextResponse.json({ code: status === 401 || status === 403 ? 'HR_AUDIT_EXPORT_DENIED'
    : status === 404 ? 'HR_AUDIT_EXPORT_NOT_FOUND' : status === 400 ? 'HR_AUDIT_EXPORT_INVALID'
      : 'HR_AUDIT_EXPORT_UNAVAILABLE' }, { status, headers: noStore });
}

function errorStatus(error: unknown) {
  if (error instanceof OrganizationAuthorizationError) return error.status;
  if (error && typeof error === 'object' && 'code' in error && error.code === '42501') return 403;
  return 503;
}

export async function HEAD(request: Request, context: Context) {
  const target = scope(request, true);
  if (!target) return new Response(null, { status: 400, headers: noStore });
  try {
    const access = await guard(context);
    if (!access) return new Response(null, { status: 403, headers: noStore });
    const db = await createClient();
    const read = await db.rpc('p6one_hr_audit_responses_read' as never, {
      p_tenant: access.organizationId, p_audit: target.auditId,
    } as never);
    if (read.error) throw read.error;
    return new Response(null, { status: read.data ? 204 : 404, headers: noStore });
  } catch (error) {
    return new Response(null, { status: errorStatus(error), headers: noStore });
  }
}

export async function GET(request: Request, context: Context) {
  const target = scope(request, false);
  if (!target || !target.format || !target.language) return failure(400);
  try {
    const access = await guard(context);
    if (!access) return failure(403);
    const db = await createClient();
    const input = { p_tenant: access.organizationId, p_audit: target.auditId } as never;
    const [audit, answers, actions] = await Promise.all([
      db.rpc('p6one_hr_audit_read' as never, input),
      db.rpc('p6one_hr_audit_responses_read' as never, input),
      target.format === 'xlsx' ? db.rpc('p6one_hr_audit_actions_read' as never, input) : Promise.resolve(undefined),
    ]);
    if (audit.error || answers.error) throw audit.error ?? answers.error;
    if (!audit.data || !answers.data) return failure(404);
    const [header, responseState] = [audit.data, answers.data] as unknown as HrAuditReportInput;
    // CAPA READ is enforced by its own scoped RPC, independently of audit EXPORT.
    if (actions?.error && !['42501', 'PGRST202'].includes(actions.error.code)) throw actions.error;
    const actionState = actions === undefined ? undefined
      : actions.error || !actions.data ? null : actions.data as unknown as HrAuditReportActions;
    const report = projectHrAuditReport(header, responseState, target.auditId, target.language, actionState);
    request.signal.throwIfAborted();
    const bytes = await renderHrAuditReport(report, target.format, target.language);
    return new Response(new Uint8Array(bytes), { headers: {
      ...noStore,
      'Content-Type': target.format === 'pdf' ? 'application/pdf' : excelMime,
      'Content-Disposition': `attachment; filename="${report.fileName}.${target.format}"`,
      'X-Audit-Id': target.auditId,
    } });
  } catch (error) {
    return failure(errorStatus(error));
  }
}
