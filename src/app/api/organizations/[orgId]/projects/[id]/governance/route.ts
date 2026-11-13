import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {businessErrors} from '@/lib/business/command';
import {projectGovernanceErrors, projectRecordTargetMatches, validateProjectRecordRequest} from '@/lib/business/projectGovernance';
const headers = {'Cache-Control': 'private, no-store'};
type Context = {params: Promise<{orgId: string; id: string}>};
async function authorizedContext(context: Context) {
  const {orgId, id} = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw Error('VALIDATION_ERROR');
  const ctx = await getUiContext(orgId);
  const tenant = ctx?.tenants.find(item => item.id === orgId || item.slug === orgId);
  if (!ctx || !tenant) throw Error('TENANT_DENIED');
  if (!ctx.allowedModules.includes('projects')) throw Error('ENTITLEMENT_DENIED');
  const db = await createClient();
  const detail = await db.rpc('p6_project_record_detail' as never, {p_tenant: tenant.id, p_project: id} as never);
  if (detail.error) throw Error(detail.error.message);
  return {db, tenant, id, detail: detail.data as unknown as {versions: {id: string}[]}};
}
function failure(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  const errors = {...businessErrors, ...projectGovernanceErrors};
  const code = Object.keys(errors).find(key => message.includes(key));
  return NextResponse.json({error: code ?? 'BACKEND_UNAVAILABLE', message: code ? errors[code] : 'Le contrat KOM/RdL/RETEX n’est pas disponible dans cet environnement. Aucun enregistrement n’a été confirmé.'},
    {status: code && ['TENANT_DENIED','ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED'].includes(code) ? 403 : code ? 400 : 503, headers});
}
export async function GET(_request: Request, context: Context) {
  try {return NextResponse.json((await authorizedContext(context)).detail, {headers});} catch (error) {return failure(error);}
}
export async function POST(request: Request, context: Context) {
  try {
    if (!sameOriginBusinessRequest(request)) return NextResponse.json({error: 'FORBIDDEN', message: 'Origine de la demande non autorisée.'}, {status: 403, headers});
    if (Number(request.headers.get('content-length') ?? 0) > 100000) throw Error('VALIDATION_ERROR');
    const command = validateProjectRecordRequest(await request.json());
    const {db, tenant, id, detail} = await authorizedContext(context);
    if (!projectRecordTargetMatches(id, command, detail.versions)) throw Error('TENANT_DENIED');
    const result = await db.rpc('p6_project_record_command' as never, {p_tenant: tenant.id, p_operation: command.operation, p_request: command.requestId, p_target: command.targetId, p_payload: command.payload, p_reason: command.reason} as never);
    if (result.error) throw Error(result.error.message);
    return NextResponse.json({ok: true, result: result.data}, {headers});
  } catch (error) {return failure(error);}
}
