import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { RecoveryAction } from '@/lib/auth/mfaRecoveryContract';
import { recoveryAdmin, recoveryControl, RecoveryServiceError, verifiedSessionClaims } from './mfaRecoveryRuntime';

type Context = { client: SupabaseClient; user: User; accessToken: string; sessionId: string; mfaVerifiedAt: string | null };
function digest(value: string) { return createHash('sha256').update(value).digest('hex'); }
function id(body: Record<string, unknown>) {
  if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) throw new RecoveryServiceError('RECOVERY_NOT_AVAILABLE', 404);
  return body.id;
}
function code(body: Record<string, unknown>, field = 'code') {
  if (typeof body[field] !== 'string' || body[field].length > 200) throw new RecoveryServiceError('RECOVERY_PROOF_REFUSED');
  return body[field] as string;
}

export async function performRecovery(action: RecoveryAction, context: Context, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { client, user, accessToken, sessionId, mfaVerifiedAt } = context;
  const call = (operation: string, payload: Record<string, unknown> = {}) => recoveryControl(operation, user.id, sessionId, { ...payload, mfa_verified_at: mfaVerifiedAt });
  const base = action === 'start' || action.startsWith('codes-') || action === 'reauthenticate' || action === 'review' || action === 'state' && !body.id ? {} : { id: id(body) };
  if (Object.hasOwn(body, 'subjectId') || Object.hasOwn(body, 'actorId') || Object.hasOwn(body, 'mfa_verified_at')) throw new RecoveryServiceError('RECOVERY_NOT_AUTHORIZED', 403);
  if (action === 'start') {
    const reason = typeof body.reason === 'string' ? body.reason : 'LOST_AUTHENTICATOR';
    if (!['LOST_AUTHENTICATOR','PHONE_CHANGED','FACTOR_INACCESSIBLE'].includes(reason)) throw new RecoveryServiceError('RECOVERY_INVALID_REQUEST', 400);
    return call('start', { reason, ...(body.tenant_id ? { tenant_id: body.tenant_id } : {}), ...(body.code ? { digest: digest(code(body).trim()) } : {}) });
  }
  if (action === 'state') return { ...await call('state', base), accountLabel: user.email ?? 'Compte connecté' };
  if (action === 'review') return call('review');
  if (action === 'approve') return call('approve', base);
  if (action === 'cancel') return call('cancel', base);
  if (action === 'resume') return call('resume', base);
  if (action === 'timeline') return call('timeline', base);
  if (action === 'reauthenticate') {
    const factors = await client.auth.mfa.listFactors();
    const factor = factors.data?.totp.find(item => item.status === 'verified');
    if (factors.error || !factor || !/^\d{6}$/.test(code(body))) throw new RecoveryServiceError('RECOVERY_PROOF_REFUSED');
    const verified = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code(body) });
    if (verified.error) throw new RecoveryServiceError('RECOVERY_PROOF_REFUSED');
    return { verified: true };
  }
  if (action === 'authorize-code') return call('authorize_code', { ...base, digest: digest(code(body).trim()) });
  if (action === 'codes-status') return call('codes_status');
  if (action === 'codes-revoke') return call('codes_revoke');
  if (action === 'codes-generate') {
    const codes = Array.from({ length: 8 }, () => randomBytes(32).toString('base64url'));
    await call('codes_generate', { digests: codes.map(digest) });
    return { codes, shownOnce: true };
  }
  if (action === 'identity-start') {
    await call('state', base);
    if (!user.email || !user.email_confirmed_at) throw new RecoveryServiceError('RECOVERY_IDENTITY_NOT_VERIFIED');
    const response = await client.auth.signInWithOtp({ email: user.email, options: { shouldCreateUser: false } });
    if (response.error) throw new RecoveryServiceError('RECOVERY_IDENTITY_DELIVERY_UNAVAILABLE', 503);
    return { sent: true };
  }
  if (action === 'identity-verify') {
    if (!user.email) throw new RecoveryServiceError('RECOVERY_IDENTITY_NOT_VERIFIED');
    const result = await client.auth.verifyOtp({ email: user.email, token: code(body), type: 'email' });
    if (result.error || result.data.user?.id !== user.id || !result.data.session) throw new RecoveryServiceError('RECOVERY_PROOF_REFUSED');
    const verified = verifiedSessionClaims(result.data.session.access_token, user.id);
    return call('identity_verified', { ...base, identity_method: 'EMAIL_OTP', identity_session: verified.sessionId });
  }
  if (action === 'challenge') {
    const challenge = randomBytes(32).toString('base64url');
    const state = await call('issue_challenge', { ...base, digest: digest(challenge) });
    return { ...state, challenge };
  }
  if (action === 'verify-challenge') {
    if (!/^[A-Za-z0-9_-]{43}$/.test(code(body, 'challenge'))) throw new RecoveryServiceError('RECOVERY_PROOF_REFUSED');
    const claim = await call('claim_revocation', { ...base, digest: digest(code(body, 'challenge')) });
    const factors = claim.oldFactors;
    if (!Array.isArray(factors) || claim.subjectId !== user.id) throw new RecoveryServiceError('RECOVERY_NOT_AUTHORIZED', 403);
    const admin = await recoveryAdmin();
    try {
      for (const factor of factors) {
        if (typeof factor !== 'string') throw new Error('Invalid factor binding');
        const removed = await admin.auth.admin.mfa.deleteFactor({ userId: user.id, id: factor });
        if (removed.error) throw new Error('Provider operation not confirmed');
      }
      const listed = await admin.auth.admin.mfa.listFactors({ userId: user.id });
      if (listed.error || listed.data.factors.some(factor => factors.includes(factor.id))) throw new Error('Factor absence not confirmed');
      const signedOut = await admin.auth.admin.signOut(accessToken, 'global');
      if (signedOut.error) throw new Error('Session action not confirmed');
      return await call('revocation_confirmed', base);
    } catch {
      try { await call('provider_failure', base); } catch { /* Durable quarantine is never lifted on a provider/DB error. */ }
      throw new RecoveryServiceError('RECOVERY_RECONCILIATION_REQUIRED', 503);
    }
  }
  if (action === 'reconcile') {
    const pending = await call('reconciliation_context', base);
    if (!Array.isArray(pending.oldFactors) || pending.subjectId !== user.id) throw new RecoveryServiceError('RECOVERY_NOT_AUTHORIZED', 403);
    const admin = await recoveryAdmin();
    const listed = await admin.auth.admin.mfa.listFactors({ userId: user.id });
    if (listed.error || listed.data.factors.some(factor => (pending.oldFactors as unknown[]).includes(factor.id))) {
      throw new RecoveryServiceError('RECOVERY_OPERATOR_REVIEW_REQUIRED', 409);
    }
    const signedOut = await admin.auth.admin.signOut(accessToken, 'global');
    if (signedOut.error) throw new RecoveryServiceError('RECOVERY_RECONCILIATION_REQUIRED', 503);
    return call('revocation_confirmed', base);
  }
  if (action === 'reset-enrollment') {
    const pending = await call('reset_enrollment_context', base);
    if (typeof pending.factorId !== 'string') throw new RecoveryServiceError('RECOVERY_NOT_READY');
    const removed = await client.auth.mfa.unenroll({ factorId: pending.factorId });
    if (removed.error) throw new RecoveryServiceError('RECOVERY_ENROLLMENT_UNAVAILABLE', 503);
    return call('reset_enrollment_confirmed', base);
  }
  if (action === 'enroll') {
    const intent = await call('enrollment_intent', base);
    if (intent.existingFactor) throw new RecoveryServiceError('RECOVERY_ENROLLMENT_ALREADY_PENDING');
    const enrolled = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'P6ONE — nouvelle application', issuer: 'P6ONE' });
    if (enrolled.error || enrolled.data.type !== 'totp') throw new RecoveryServiceError('RECOVERY_ENROLLMENT_UNAVAILABLE', 503);
    try { await call('enrollment_registered', { ...base, factor_id: enrolled.data.id }); }
    catch {
      await client.auth.mfa.unenroll({ factorId: enrolled.data.id });
      throw new RecoveryServiceError('RECOVERY_ENROLLMENT_UNAVAILABLE', 503);
    }
    // Never return the seed/otpauth URI. Only the provider's QR image is sent,
    // transiently as an image response; no seed/URI in HTML, storage or logs.
    const image = enrolled.data.totp.qr_code;
    const svg = image.startsWith('data:image/svg+xml;utf-8,') ? image.slice('data:image/svg+xml;utf-8,'.length) : image;
    if (!svg.includes('<svg') || /<script|foreignObject|(?:href|src)\s*=/iu.test(svg)) throw new RecoveryServiceError('RECOVERY_ENROLLMENT_UNAVAILABLE', 503);
    return { enrollmentImage: svg };
  }
  if (action === 'verify-factor') {
    const bound = await call('verification_context', base);
    if (typeof bound.factorId !== 'string' || !/^\d{6}$/.test(code(body))) throw new RecoveryServiceError('RECOVERY_PROOF_REFUSED');
    const verified = await client.auth.mfa.challengeAndVerify({ factorId: bound.factorId, code: code(body) });
    if (verified.error || !verified.data.access_token) throw new RecoveryServiceError('RECOVERY_PROOF_REFUSED');
    const claims = verifiedSessionClaims(verified.data.access_token, user.id);
    return recoveryControl('complete', user.id, claims.sessionId, { ...base, mfa_verified_at: claims.mfaVerifiedAt });
  }
  if (action === 'complete') return call('complete', base);
  throw new RecoveryServiceError('RECOVERY_ACTION_NOT_AVAILABLE', 400);
}
