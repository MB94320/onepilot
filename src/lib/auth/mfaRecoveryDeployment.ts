import { validatePreviewBackend } from "./previewBackend.ts";

/** Non-secret, deterministic deployment policy. Inputs MUST come from server
 * deployment configuration, never request headers, cookies, bodies or claims. */
export type RecoveryEnvironment = Readonly<Record<string, string | undefined>>;
export type RecoveryDeploymentPolicy = Readonly<{
  kind: 'qa' | 'production'; authOrigin: string; database: string;
  securityDelaySeconds: 300 | 86400;
}>;
export class RecoveryDeploymentError extends Error {
  constructor() { super('RECOVERY_DEPLOYMENT_UNAVAILABLE'); }
}
const deny = (): never => { throw new RecoveryDeploymentError(); };

export function productionRecoveryRequired(env: RecoveryEnvironment) {
  return env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview'
    || env.P6ONE_MFA_RECOVERY_ENVIRONMENT === 'production';
}

function origin(value: string | undefined) {
  try {
    const url = new URL(value ?? '');
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return deny();
    return url;
  } catch { return deny(); }
}

export function recoveryDeploymentPolicy(env: RecoveryEnvironment): RecoveryDeploymentPolicy | null {
  const production = productionRecoveryRequired(env);
  let url: URL;
  try { url = origin(env.NEXT_PUBLIC_SUPABASE_URL); }
  catch { if (production || env.P6ONE_MFA_RECOVERY_ENABLED === '1') return deny(); return null; }
  const localQa = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname) && url.port === '56430';
  if (localQa && !production) {
    // A QA flag can NEVER override NODE_ENV=production or a hosted deployment.
    if (!['development', 'test'].includes(env.NODE_ENV ?? '') || env.VERCEL === '1' || env.VERCEL_ENV
      || env.P6ONE_MFA_RECOVERY_ENVIRONMENT && env.P6ONE_MFA_RECOVERY_ENVIRONMENT !== 'qa') return deny();
    return { kind: 'qa', authOrigin: url.origin, database: 'p6one_business_completion_20261012a', securityDelaySeconds: 300 };
  }
  if (!production && env.P6ONE_MFA_RECOVERY_ENABLED !== '1') return null;
  // Hosted Preview uses the same attested recovery policy on its isolated DEV project.
  const preview = env.VERCEL_ENV === 'preview';
  if (preview) {
    try { validatePreviewBackend(env); } catch { return deny(); }
  }
  const deploymentEnvironment = preview ? 'preview' : 'production';
  if (!production || env.P6ONE_MFA_RECOVERY_ENVIRONMENT !== deploymentEnvironment || env.P6ONE_MFA_RECOVERY_ENABLED !== '1'
    || env.VERCEL_ENV && env.VERCEL_ENV !== deploymentEnvironment
    || env.P6ONE_LOCAL_QA && env.P6ONE_LOCAL_QA !== '0' || env.P6ONE_QA_AUTH_ADMIN_TOKEN
    || env.P6ONE_MFA_RECOVERY_SECURITY_DELAY_SECONDS && env.P6ONE_MFA_RECOVERY_SECURITY_DELAY_SECONDS !== '86400'
    || url.protocol !== 'https:' || url.port || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(url.hostname)
    || /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(url.hostname) || /^[\d.]+$/.test(url.hostname)) return deny();
  const expected = origin(env.P6ONE_MFA_RECOVERY_AUTH_ORIGIN);
  const database = env.P6ONE_MFA_RECOVERY_DATABASE;
  if (expected.origin !== url.origin || !database || !/^[a-z][a-z0-9_]{0,62}$/.test(database)
    || /(?:^|_)(?:qa|test|dev|development|staging|completion)(?:_|$)/.test(database)) return deny();
  return { kind: 'production', authOrigin: url.origin, database, securityDelaySeconds: 86400 };
}

/** Attest the DB actually selected by PostgREST, NOT an app-only 24h timer.
 * This contract intentionally rejects the QA SQL on a production deployment. */
export function assertRecoveryDatabasePolicy(policy: RecoveryDeploymentPolicy, value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return deny();
  const evidence = value as Record<string, unknown>;
  const required = policy.kind === 'production'
    ? ['database', 'auth_origin', 'delay_seconds', 'policy_version', 'environment', 'guard_hook', 'rate_limit_enforced']
    : ['database', 'delay_seconds'];
  if (required.some(key => !Object.hasOwn(evidence, key))) return deny();
  if (evidence.database !== policy.database || evidence.delay_seconds !== policy.securityDelaySeconds) return deny();
  if (policy.kind === 'production' && (evidence.policy_version !== 'mfa-production-v1'
    || evidence.auth_origin !== policy.authOrigin
    || evidence.environment !== 'production' || evidence.guard_hook !== 'public.p6one_mfa_recovery_guard'
    || evidence.rate_limit_enforced !== true)) return deny();
}

/** No cache: each sensitive operation must observe the actual DB policy.
 * A failed probe MUST NOT invoke the operation, including on a stale instance. */
export async function withRecoveryDatabasePolicy<T>(policy: RecoveryDeploymentPolicy,
  readDeployment: () => Promise<unknown>, operation: () => Promise<T>): Promise<T> {
  if (policy.kind === 'production') assertRecoveryDatabasePolicy(policy, await readDeployment());
  return operation();
}

/** The private Founder preview uses the hosted DEMO's own session quarantine
 * guard. Recovery operations and privileged credentials remain disabled. */
export function useDemoSessionRecoveryGuard(env: RecoveryEnvironment) {
  if (env.P6ONE_DEMO_RECOVERY_GATE !== 'backend-guard-v1') return false;
  if (env.NODE_ENV !== 'production' || env.VERCEL || env.VERCEL_ENV
    || env.P6ONE_MFA_RECOVERY_ENVIRONMENT || env.P6ONE_MFA_RECOVERY_ENABLED !== '0'
    || env.SUPABASE_SERVICE_ROLE_KEY || env.P6ONE_QA_AUTH_ADMIN_TOKEN
    || env.NEXT_PUBLIC_SUPABASE_URL !== 'https://rstazhtzkfftspusooqc.supabase.co'
    || env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN !== 'https://p6one-qa.test:8443') return deny();
  return true;
}

export function demoSessionRecoveryAllowed(result: { status: number; data: unknown; error: { code?: string; message?: string } | null }) {
  if (result.error?.code === 'PT403' && result.error.message === 'MFA_RECOVERY_ACCESS_DENIED') return false;
  if (result.error || result.data !== null || (result.status !== 200 && result.status !== 204)) return deny();
  return true;
}

/** Restrict privileged SDK transport to its actual recovery operations. */
export function recoveryAdminTargetAllowed(authOrigin: string, target: URL) {
  return target.origin === authOrigin && !target.username && !target.password && !target.hash
    && (target.pathname.startsWith('/auth/v1/admin/') || target.pathname === '/auth/v1/logout'
      || target.pathname === '/rest/v1/rpc/p6one_mfa_recovery_control');
}
