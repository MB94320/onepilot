import 'server-only';
import { readFile } from 'node:fs/promises';
import { createClient as newClient } from '@supabase/supabase-js';
import { productionRecoveryRequired, recoveryAdminTargetAllowed, recoveryDeploymentPolicy, withRecoveryDatabasePolicy } from '@/lib/auth/mfaRecoveryDeployment';

export function recoveryGateRequired() {
  return productionRecoveryRequired(process.env) || process.env.P6ONE_MFA_RECOVERY_ENABLED === '1'
    || /^http:\/\/(?:127\.0\.0\.1|localhost):56430\/?$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
}

export function recoveryEnabled() {
  try { return recoveryDeploymentPolicy(process.env) !== null; } catch { return false; }
}

/** Reads only the explicit server credential contract. No discovery/fallback to
 * containers, no JWT signing, and no secret exposed by this module. */
export async function recoveryAdmin() {
  if (!recoveryEnabled()) throw new RecoveryServiceError('RECOVERY_SERVICE_UNAVAILABLE', 503);
  const policy = recoveryDeploymentPolicy(process.env);
  if (!policy) throw new RecoveryServiceError('RECOVERY_SERVICE_UNAVAILABLE', 503);
  const qa = policy.kind === 'qa';
  let credential = qa ? process.env.P6ONE_QA_AUTH_ADMIN_TOKEN : process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (qa && !credential) {
    const content = await readFile('C:\\projets\\onepilot\\.env.qa.mfa.local', 'utf8');
    credential = /^P6ONE_QA_AUTH_ADMIN_TOKEN=([^\r\n]+)$/m.exec(content)?.[1];
  }
  if (!credential || /[\s<>]/u.test(credential)) throw new Error('RECOVERY_SERVICE_UNAVAILABLE');
  return newClient(policy.authOrigin, credential, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, debug: false },
    global: { fetch: async (input, init) => {
      try {
        const target = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
        if (!recoveryAdminTargetAllowed(policy.authOrigin, target)) return new Response('{}', { status: 403 });
        return await fetch(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(12000) });
      } catch { return new Response('{}', { status: 503, headers: { 'content-type': 'application/json' } }); }
    } },
  });
}

export function verifiedSessionClaims(accessToken: string, subjectId: string) {
  // Only invoke AFTER official auth.getUser() verified this exact access token.
  const claims = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString('utf8'));
  if (claims.sub !== subjectId || typeof claims.session_id !== 'string') throw new Error('RECOVERY_SESSION_REQUIRED');
  const times = Array.isArray(claims.amr) ? claims.amr.filter((entry: { method?: string }) => ['totp','mfa/totp'].includes(entry.method ?? ''))
    .map((entry: { timestamp?: number }) => entry.timestamp).filter((value: unknown): value is number => typeof value === 'number') : [];
  return { sessionId: claims.session_id as string, mfaVerifiedAt: times.length ? new Date(Math.max(...times) * 1000).toISOString() : null };
}

export async function recoveryControl(action: string, actor: string, session: string, input: Record<string, unknown> = {}) {
  const client = await recoveryAdmin();
  const policy = recoveryDeploymentPolicy(process.env);
  if (!policy) throw new RecoveryServiceError('RECOVERY_SERVICE_UNAVAILABLE', 503);
  const result = await withRecoveryDatabasePolicy(policy, async () => {
    const deployment = await client.rpc('p6one_mfa_recovery_control', { p_action: 'deployment', p_actor: actor, p_session: session, p_input: {} });
    if (deployment.error) throw new RecoveryServiceError('RECOVERY_SERVICE_UNAVAILABLE', 503);
    return deployment.data;
  }, async () => await client.rpc('p6one_mfa_recovery_control', { p_action: action, p_actor: actor, p_session: session, p_input: input }));
  if (result.error) throw new RecoveryServiceError(result.error.message, Number(result.error.code?.replace('PT','')) || 409);
  if (result.data?.error) throw new RecoveryServiceError(result.data.error,
    result.data.error === 'RECOVERY_TRY_LATER' ? 429 : result.data.error === 'RECOVERY_NOT_AVAILABLE' ? 404 : 409);
  return result.data as Record<string, unknown>;
}

/** A separate committed RPC before provider calls: failed OTP/TOTP attempts
 * cannot roll their counters back with a later workflow/provider exception. */
export async function admitRecoveryAttempt(action: string, actor: string, session: string) {
  if (recoveryDeploymentPolicy(process.env)?.kind !== 'production') return;
  const result = await recoveryControl('route_attempt', actor, session, { action });
  if (result.allowed !== true) throw new RecoveryServiceError('RECOVERY_TRY_LATER', 429);
}

export async function auditRecoveryDenial(actor: string, session: string) {
  if (recoveryDeploymentPolicy(process.env)?.kind === 'production') await recoveryControl('denied_event', actor, session);
}
export class RecoveryServiceError extends Error {
  constructor(readonly safeCode: string, readonly status = 409) { super('Recovery operation not completed'); }
}
