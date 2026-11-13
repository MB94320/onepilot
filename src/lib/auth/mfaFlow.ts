export type MfaFactor = Readonly<{
  id: string;
  friendly_name?: string;
  factor_type: string;
  status: "verified" | "unverified" | string;
  created_at: string;
  updated_at: string;
  last_challenged_at?: string;
}>;

type MfaApiError = Readonly<{ message?: string; status?: number; code?: string }>;
type MfaResult<T> = Promise<{ data: T | null; error: MfaApiError | null }>;

export type MfaApi = Readonly<{
  listFactors: () => MfaResult<{ all: MfaFactor[] }>;
  enroll: (params: { factorType: "totp"; friendlyName: string; issuer: string }) => MfaResult<{
    id: string;
    type: "totp";
    friendly_name?: string;
    totp: { qr_code: string; secret: string; uri: string };
  }>;
  challenge: (params: { factorId: string }) => MfaResult<{ id: string; type: "totp"; expires_at: number }>;
  verify: (params: { factorId: string; challengeId: string; code: string }) => MfaResult<unknown>;
  unenroll: (params: { factorId: string }) => MfaResult<{ id: string }>;
  getAuthenticatorAssuranceLevel: () => MfaResult<{
    currentLevel: string | null;
    nextLevel: string | null;
    currentAuthenticationMethods: unknown[];
  }>;
}>;

export type MfaOverview = Readonly<{
  factors: MfaFactor[];
  verifiedFactors: MfaFactor[];
  unverifiedFactors: MfaFactor[];
  currentLevel: string | null;
  nextLevel: string | null;
}>;

export type TotpEnrollment = Readonly<{
  factorId: string;
  challengeId: string;
  challengeExpiresAt: number;
  qrCode: string;
  secret: string;
}>;

export class MfaFlowError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "MfaFlowError";
    this.code = code;
  }
}

function apiFailure(stage: string, error: MfaApiError | null): never {
  throw new MfaFlowError(stage, error?.message || stage);
}

export function mfaErrorMessage(error: unknown): string {
  if (error instanceof MfaFlowError && error.code === "MFA_CODE_FORMAT") {
    return "Saisissez les 6 chiffres affichés par votre application d’authentification.";
  }

  const source = error instanceof Error ? error.message : "";
  const message = source.toLowerCase();
  if (message.includes("expired") || (message.includes("challenge") && message.includes("invalid"))) {
    return "Le défi MFA a expiré. Générez un nouveau défi puis saisissez un nouveau code.";
  }
  if (message.includes("invalid") || message.includes("totp") || message.includes("code")) {
    return "Le code est invalide ou n’est plus valable. Vérifiez l’heure de votre appareil puis réessayez.";
  }
  if (message.includes("already") || message.includes("exists") || message.includes("factor")) {
    return "Un facteur MFA existe déjà. Supprimez uniquement la configuration incomplète avant de recommencer.";
  }
  if (message.includes("session") || message.includes("jwt") || message.includes("unauthorized")) {
    return "La session a expiré. Reconnectez-vous avant de reprendre la configuration MFA.";
  }
  if (message.includes("network") || message.includes("fetch") || message.includes("timeout")) {
    return "Le service d’authentification est momentanément inaccessible. Réessayez sans fermer cette page.";
  }
  return "La vérification MFA n’a pas abouti. Aucun secret n’a été enregistré par ONEPILOT.";
}

export async function loadMfaOverview(mfa: MfaApi): Promise<MfaOverview> {
  const [factorResult, aalResult] = await Promise.all([mfa.listFactors(), mfa.getAuthenticatorAssuranceLevel()]);
  if (factorResult.error || !factorResult.data) apiFailure("MFA_LIST_FAILED", factorResult.error);
  if (aalResult.error || !aalResult.data) apiFailure("MFA_AAL_FAILED", aalResult.error);
  const factors = factorResult.data.all;
  return {
    factors,
    verifiedFactors: factors.filter((factor) => factor.status === "verified"),
    unverifiedFactors: factors.filter((factor) => factor.status !== "verified"),
    currentLevel: aalResult.data.currentLevel,
    nextLevel: aalResult.data.nextLevel,
  };
}

export async function beginTotpEnrollment(mfa: MfaApi): Promise<TotpEnrollment> {
  const enrollment = await mfa.enroll({ factorType: "totp", friendlyName: "ONEPILOT Authenticator", issuer: "ONEPILOT" });
  if (enrollment.error || !enrollment.data) apiFailure("MFA_ENROLL_FAILED", enrollment.error);
  const challenge = await mfa.challenge({ factorId: enrollment.data.id });
  if (challenge.error || !challenge.data) apiFailure("MFA_CHALLENGE_FAILED", challenge.error);
  return {
    factorId: enrollment.data.id,
    challengeId: challenge.data.id,
    challengeExpiresAt: challenge.data.expires_at,
    qrCode: enrollment.data.totp.qr_code,
    secret: enrollment.data.totp.secret,
  };
}

export async function renewTotpChallenge(mfa: MfaApi, enrollment: TotpEnrollment): Promise<TotpEnrollment> {
  const challenge = await mfa.challenge({ factorId: enrollment.factorId });
  if (challenge.error || !challenge.data) apiFailure("MFA_CHALLENGE_FAILED", challenge.error);
  return { ...enrollment, challengeId: challenge.data.id, challengeExpiresAt: challenge.data.expires_at };
}

export async function verifyTotpEnrollment(mfa: MfaApi, enrollment: TotpEnrollment, rawCode: string): Promise<MfaOverview> {
  const code = rawCode.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) throw new MfaFlowError("MFA_CODE_FORMAT", "A six-digit TOTP code is required");
  const verification = await mfa.verify({ factorId: enrollment.factorId, challengeId: enrollment.challengeId, code });
  if (verification.error) apiFailure("MFA_VERIFY_FAILED", verification.error);
  const overview = await loadMfaOverview(mfa);
  if (overview.currentLevel !== "aal2") throw new MfaFlowError("MFA_AAL2_NOT_REACHED", "AAL2 was not reached after MFA verification");
  return overview;
}

export async function removeMfaFactor(mfa: MfaApi, factorId: string): Promise<MfaOverview> {
  const result = await mfa.unenroll({ factorId });
  if (result.error) apiFailure("MFA_UNENROLL_FAILED", result.error);
  return loadMfaOverview(mfa);
}
