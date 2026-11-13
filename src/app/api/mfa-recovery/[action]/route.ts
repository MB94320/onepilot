import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { recoveryAction, recoverySameOrigin } from '@/lib/auth/mfaRecoveryContract';
import { performRecovery } from '@/lib/server/auth/mfaRecoveryService';
import { admitRecoveryAttempt, auditRecoveryDenial, recoveryEnabled, RecoveryServiceError, verifiedSessionClaims } from '@/lib/server/auth/mfaRecoveryRuntime';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store', 'Pragma': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
async function handle(request: NextRequest, route: { params: Promise<{ action: string }> }) {
  try {
    if (!recoveryEnabled()) throw new RecoveryServiceError('RECOVERY_SERVICE_UNAVAILABLE', 503);
    const action = recoveryAction((await route.params).action);
    if (!action) return NextResponse.json({ message: 'Opération indisponible.' }, { status: 404, headers });
    if (request.method === 'POST' && !recoverySameOrigin(request.url, request.headers.get('origin'))) {
      return NextResponse.json({ message: 'Cette demande doit être effectuée depuis votre espace sécurisé.' }, { status: 403, headers });
    }
    if (request.method === 'GET' && !['state','review','codes-status','timeline'].includes(action)) return new NextResponse(null, { status: 405, headers });
    const client = await createClient();
    const auth = await client.auth.getUser();
    if (auth.error || !auth.data.user) return NextResponse.json({ message: 'Reconnectez-vous pour poursuivre votre récupération.' }, { status: 401, headers });
    const session = await client.auth.getSession();
    if (!session.data.session) throw new RecoveryServiceError('RECOVERY_SESSION_REQUIRED', 401);
    const claims = verifiedSessionClaims(session.data.session.access_token, auth.data.user.id);
    await admitRecoveryAttempt(action, auth.data.user.id, claims.sessionId);
    if (Number(request.headers.get('content-length') ?? 0) > 4096) throw new RecoveryServiceError('RECOVERY_INVALID_REQUEST', 400);
    const raw = request.method === 'POST' ? await request.text() : '';
    if (Buffer.byteLength(raw, 'utf8') > 4096) throw new RecoveryServiceError('RECOVERY_INVALID_REQUEST', 400);
    let input: Record<string, unknown>;
    try { input = request.method === 'POST' ? JSON.parse(raw) : Object.fromEntries(request.nextUrl.searchParams); }
    catch { throw new RecoveryServiceError('RECOVERY_INVALID_REQUEST', 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new RecoveryServiceError('RECOVERY_INVALID_REQUEST', 400);
    let result: Record<string, unknown>;
    try {
      result = await performRecovery(action, { client, user: auth.data.user, accessToken: session.data.session.access_token, ...claims }, input);
    } catch (error) {
      if (error instanceof RecoveryServiceError && error.status !== 503) await auditRecoveryDenial(auth.data.user.id, claims.sessionId);
      throw error;
    }
    if (typeof result.enrollmentImage === 'string') return new NextResponse(result.enrollmentImage, { headers: { ...headers, 'Content-Type': 'image/svg+xml', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
    return NextResponse.json(result, { headers });
  } catch (error) {
    const known = error instanceof RecoveryServiceError;
    const safeStatus = known && [400,401,403,404,409,429,503].includes(error.status) ? error.status : 503;
    // A wrong account and an unknown recovery ID have the same public result.
    const status = safeStatus === 403 ? 404 : safeStatus;
    return NextResponse.json({ message: status === 401 ? 'Reconnectez-vous pour poursuivre.'
      : status === 429 ? 'Trop de tentatives. Réessayez plus tard.'
      : status === 403 || status === 404 ? 'Cette demande n’est pas disponible pour votre compte.'
      : status === 409 ? 'Cette étape ne peut pas être validée. Actualisez l’état de votre récupération.'
      : 'La récupération ne peut pas être confirmée pour le moment. Vos accès restent protégés.' }, { status, headers: status === 429 ? { ...headers, 'Retry-After': '900' } : headers });
  }
}
export const GET = handle;
export const POST = handle;
