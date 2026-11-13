/**
 * Non-executing recovery review foundations. No Auth, database or network calls.
 * Evidence must eventually be loaded and verified by a trusted server adapter,
 * never accepted from a browser payload. This checklist is NOT authorization.
 */
export type RecoveryBinding = Readonly<{
  requestId: string;
  environment: "qa" | "production";
  authProjectId: string;
  subjectId: string;
  tenantId: string | null;
}>;

export function sameRecoveryBinding(left: RecoveryBinding, right: RecoveryBinding): boolean {
  return Boolean(left.requestId && left.authProjectId && left.subjectId)
    && left.requestId === right.requestId
    && left.environment === right.environment
    && left.authProjectId === right.authProjectId
    && left.subjectId === right.subjectId
    && left.tenantId === right.tenantId;
}

export const BOOTSTRAP_REVIEW_REQUIREMENTS = [
  "sole_founder_registry_check",
  "no_independent_authority_verified",
  "platform_ownership_verified",
  "operator_strong_reauthentication",
  "owner_explicit_approval",
  "account_reauthentication",
  "notification_channel_verified",
  "security_delay_elapsed",
  "durable_single_use_claim",
  "all_business_paths_quarantined",
  "old_sessions_and_access_tokens_denied",
  "append_only_audit_ready",
  "reenrollment_resume_ready",
  "permissions_unchanged_verified",
] as const;

export type BootstrapReviewRequirement = (typeof BOOTSTRAP_REVIEW_REQUIREMENTS)[number];
export type RecoveryReviewEvidence = Readonly<{
  requirement: BootstrapReviewRequirement;
  binding: RecoveryBinding;
  // Reference to a controlled evidence record, NEVER an OTP, QR, token or key.
  evidenceReference: string;
  result: "verified" | "missing" | "refused";
  verifiedAt: number;
  validUntil: number;
}>;

export function reviewBootstrapPrerequisites(input: {
  binding: RecoveryBinding;
  evidence: readonly RecoveryReviewEvidence[];
  now: number;
}): Readonly<{
  status: "BLOCKED" | "READY_FOR_QA_REVIEW";
  executionAuthorized: false;
  blockers: readonly string[];
}> {
  const blockers: string[] = [];
  if (!Number.isFinite(input.now)) blockers.push("INVALID_SERVER_TIME");
  if (input.binding.environment !== "qa") blockers.push("QA_ONLY");
  if (!sameRecoveryBinding(input.binding, input.binding)) blockers.push("INVALID_BINDING");
  for (const requirement of BOOTSTRAP_REVIEW_REQUIREMENTS) {
    const records = input.evidence.filter((record) => record.requirement === requirement);
    // Ambiguous/duplicate evidence is refused, not silently reduced to a green result.
    const record = records.length === 1 ? records[0] : undefined;
    if (!record
      || record.result !== "verified"
      || !record.evidenceReference.trim()
      || !sameRecoveryBinding(input.binding, record.binding)
      || !Number.isFinite(record.verifiedAt)
      || !Number.isFinite(record.validUntil)
      || record.verifiedAt > input.now
      || record.validUntil <= input.now
      || record.validUntil <= record.verifiedAt) {
      blockers.push(requirement);
    }
  }
  return {
    status: blockers.length ? "BLOCKED" : "READY_FOR_QA_REVIEW",
    executionAuthorized: false,
    blockers,
  };
}

/** Eligibility for independent review only, NOT permission to revoke a factor. */
export function assistedRecoveryReviewEligible(input: {
  binding: RecoveryBinding;
  actor: {
    id: string | null;
    // From the canonical server registry, never user_metadata or UI role text.
    platformAuthority: boolean;
    assurance: "aal1" | "aal2" | null;
    reauthenticatedAt: number | null;
    authProjectId: string;
  };
  requestExpiresAt: number;
  now: number;
}): boolean {
  const { actor, binding, now, requestExpiresAt } = input;
  const maximumReauthenticationAgeMs = 5 * 60 * 1000;
  return sameRecoveryBinding(binding, binding)
    && Number.isFinite(now)
    && Number.isFinite(requestExpiresAt)
    && requestExpiresAt > now
    && Boolean(actor.id)
    && actor.id !== binding.subjectId
    && actor.platformAuthority === true
    && actor.authProjectId === binding.authProjectId
    && actor.assurance === "aal2"
    && actor.reauthenticatedAt !== null
    && Number.isFinite(actor.reauthenticatedAt)
    && actor.reauthenticatedAt <= now
    && now - actor.reauthenticatedAt <= maximumReauthenticationAgeMs;
}

const RECOVERY_PRESENTATION = {
  requested: { title: "Demande enregistrée", detail: "Votre demande doit être vérifiée avant toute modification de votre authentification." },
  identity_review: { title: "Vérification d’identité", detail: "Une vérification sécurisée est nécessaire. Votre facteur actuel reste inchangé." },
  approval_pending: { title: "Décision en attente", detail: "La vérification se poursuit auprès de l’autorité habilitée. Aucun accès supplémentaire n’est accordé." },
  reenrollment_required: { title: "Configurer une nouvelle application", detail: "L’accès métier reste suspendu jusqu’à la validation du nouveau code de sécurité." },
  verification_pending: { title: "Valider le nouveau code", detail: "Saisissez le code de votre nouvelle application pour terminer la vérification." },
  completed: { title: "Récupération terminée", detail: "Reconnectez-vous par le parcours habituel avec votre nouvelle application." },
  expired: { title: "Délai de récupération dépassé", detail: "La récupération est suspendue. Demandez une nouvelle vérification pour reprendre en sécurité." },
  refused: { title: "Récupération non autorisée", detail: "Les vérifications nécessaires n’ont pas permis d’autoriser cette demande." },
  suspended: { title: "Vérification nécessaire", detail: "La récupération ne peut pas continuer pour le moment. Aucun accès métier n’est rétabli automatiquement." },
} as const;

export function recoveryStatusPresentation(status: string): Readonly<{ title: string; detail: string }> {
  if (!Object.hasOwn(RECOVERY_PRESENTATION, status)) return RECOVERY_PRESENTATION.suspended;
  return RECOVERY_PRESENTATION[status as keyof typeof RECOVERY_PRESENTATION];
}
