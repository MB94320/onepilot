// Pure delivery ports shared by the server-only wrapper and standalone worker.
export type RecoveryNotification = Readonly<{
  idempotencyKey: string; recipient: string; subject: string; text: string;
}>;
type Control = (action: string, input: Record<string, unknown>) => Promise<Record<string, unknown>>;
type Transport = (message: RecoveryNotification) => Promise<{ accepted: boolean }>;
const messages: Readonly<Record<string, string>> = {
  RECOVERY_REQUESTED: 'Une demande de récupération de votre accès a été enregistrée.',
  RECOVERY_APPROVED: 'Votre demande de récupération a été autorisée. Le délai de sécurité reste applicable.',
  FACTOR_REVOCATION_CONFIRMED: 'Votre ancien facteur multifacteur a été révoqué.',
  NEW_FACTOR_PENDING: 'Un nouveau facteur multifacteur est en cours d’enrôlement.',
  REENROLLMENT_VERIFIED: 'Votre nouveau facteur multifacteur a été vérifié.',
  RECOVERY_COMPLETED: 'La récupération est terminée. Vos habilitations restent inchangées.',
  ATTEMPT_DENIED: 'Une tentative liée à la récupération de votre accès a été refusée.',
  RECOVERY_CANCELLED: 'Votre récupération a été annulée. Aucun accès n’est rétabli automatiquement.',
  CODES_GENERATED: 'Vos codes de secours ont été renouvelés. Les anciens codes ne sont plus utilisables.',
  CODES_REVOKED: 'Vos codes de secours ont été révoqués.',
};

/** Durable lease/ack lives in the canonical DB. The transport MUST persist an
 * idempotency key: a crash after acceptance but before ack can otherwise resend.
 * No provider error, code, challenge, token or caller-supplied recipient logged. */
export async function deliverMfaNotifications(control: Control, transport: Transport) {
  const claim = await control('notification_claim', {});
  if (!Array.isArray(claim.jobs)) throw new Error('RECOVERY_NOTIFICATION_CLAIM_UNAVAILABLE');
  let sent = 0; let failed = 0;
  for (const raw of claim.jobs) {
    if (!raw || typeof raw !== 'object') throw new Error('RECOVERY_NOTIFICATION_INVALID_JOB');
    const job = raw as Record<string, unknown>;
    if (![job.id, job.lease, job.idempotencyKey, job.recipient, job.event].every(value => typeof value === 'string' && value.length > 0)) throw new Error('RECOVERY_NOTIFICATION_INVALID_JOB');
    let accepted = false;
    try {
      const text = Object.hasOwn(messages, job.event as string) ? messages[job.event as string] : 'Une étape de sécurisation de votre accès a été enregistrée.';
      const response = await transport({ recipient: job.recipient as string, idempotencyKey: job.idempotencyKey as string,
        subject: 'P6ONE — Sécurité de votre compte', text });
      accepted = response.accepted === true;
    } catch { /* Never serialize provider errors or credentials. */ }
    await control(accepted ? 'notification_sent' : 'notification_failed', { id: job.id, lease: job.lease });
    if (accepted) sent++; else failed++;
  }
  return { sent, failed };
}
