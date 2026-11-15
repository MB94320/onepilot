import { recoveryMessage } from "../../lib/auth/mfaRecoveryContract.ts";

const fr = {
  failure: {
    session: "Reconnectez-vous pour poursuivre.",
    restricted: "Cette demande n’est pas disponible pour votre compte.",
    conflict: "Cette étape ne peut pas être validée. Actualisez l’état de votre récupération.",
    rateLimited: "Trop de tentatives. Réessayez plus tard.",
    unavailable: "La récupération ne peut pas être confirmée pour le moment. Vos accès restent protégés.",
  },
  state: {
    title: "Récupération sécurisée",
    subtitle: "Votre compte reste protégé jusqu’à la vérification de votre nouvelle application.",
    account: "Compte concerné",
    readyAt: "Fin du délai de sécurité",
    reason: "Motif",
    initialCode: "Code de secours préexistant (facultatif)",
    request: "Demander la récupération",
    backupCode: "Code de secours conservé avant cet incident",
    verifyBackupCode: "Vérifier mon code de secours",
    sendEmailCode: "Recevoir une vérification par e-mail pour la revue indépendante",
    emailCode: "Code reçu par e-mail",
    verifyIdentity: "Vérifier mon identité",
    identityVerified: "Identité vérifiée. Une autorité plateforme indépendante doit maintenant approuver la demande.",
    prepare: "Préparer la confirmation sécurisée",
    confirm: "Confirmer la récupération et remplacer mon ancien facteur",
    revoked: "Le facteur a été révoqué. Reconnectez-vous avec votre mot de passe pour associer la nouvelle application.",
    enroll: "Associer ma nouvelle application",
    qr: "Code QR temporaire pour associer votre nouvelle application d’authentification",
    newCode: "Code de votre nouvelle application",
    verifyNew: "Vérifier et rétablir mon accès",
    back: "Revenir à mon espace",
    generate: "Générer mes nouveaux codes de secours",
    resetEnrollment: "Recommencer l’association si le code QR est perdu",
    complete: "Finaliser après vérification du nouveau facteur",
    resume: "Reprendre avec une nouvelle vérification",
    reconcile: "Vérifier le résultat et reprendre",
    codes: "Mes codes de secours",
    review: "Revue indépendante plateforme",
    storage: "Conservez ces codes dans un lieu sûr. Chaque code est à usage unique et ne sera affiché qu’une fois.",
    hideCodes: "J’ai conservé mes codes, masquer",
    cancel: "Annuler la récupération",
    refresh: "Actualiser l’état",
    signIn: "Me reconnecter",
    signOut: "Me déconnecter",
  },
  reasons: {
    LOST_AUTHENTICATOR: "Application d’authentification perdue",
    PHONE_CHANGED: "Changement de téléphone",
    FACTOR_INACCESSIBLE: "Facteur inaccessible",
  },
  codes: {
    title: "Codes de secours",
    subtitle: "Préparez une récupération future avant de perdre votre application.",
    guidance: "Chaque code est à usage unique. Conservez-les hors de ce navigateur, dans un lieu sûr. Ils doivent exister avant l’incident pour servir de preuve de récupération.",
    totp: "Code actuel de votre application d’authentification",
    generate: "Générer ou remplacer mes codes",
    revoke: "Révoquer les codes inutilisés",
    rejected: "La vérification du code a été refusée. Vérifiez votre application et réessayez.",
    generated: "Les anciens codes sont révoqués. Copiez les nouveaux codes dans un lieu sûr dès maintenant.",
    revoked: "Tous vos codes de secours inutilisés ont été révoqués.",
    hideWarning: "Affichage unique. Conservez ces codes en lieu sûr.",
    hide: "J’ai conservé mes codes, masquer",
    workspace: "Mon espace",
    recover: "Récupérer mon accès",
  },
  review: {
    title: "Revue de récupération",
    subtitle: "Une autorité plateforme indépendante doit approuver la demande.",
    guidance: "La revue exige une identité vérifiée séparément et une habilitation plateforme existante.",
    totp: "Code actuel de votre application d’authentification",
    load: "Vérifier mon autorité et charger les demandes",
    mfaRejected: "La vérification MFA a été refusée. Relisez le code affiché dans votre application.",
    approvalRejected: "Approbation refusée. Vérifiez votre habilitation et l’état de vérification de l’identité.",
    approved: "Approbation enregistrée et auditée. Le délai de sécurité reste obligatoire.",
    reviewDenied: "La revue exige une autorité plateforme indépendante habilitée et une vérification MFA récente.",
    empty: "Aucune demande à examiner.",
    unavailable: "La revue est indisponible. Actualisez l’état avant de renouveler une demande.",
    request: "Demande",
    otherReason: "Récupération de compte",
    requestedAt: "Date de la demande",
    identityVerified: "Identité vérifiée par le canal existant",
    identityMissing: "Vérification d’identité encore manquante",
    approve: "Approuver avec une nouvelle vérification MFA",
    back: "Revenir à mon espace",
  },
};

const en: typeof fr = {
  failure: {
    session: "Sign in again to continue.",
    restricted: "This request is unavailable for your account.",
    conflict: "This step could not be confirmed. Refresh your recovery status.",
    rateLimited: "Too many attempts. Try again later.",
    unavailable: "Recovery cannot be confirmed right now. Your access remains protected.",
  },
  state: {
    title: "Secure account recovery",
    subtitle: "Your account remains protected until your new authenticator is verified.",
    account: "Account",
    readyAt: "Security delay ends",
    reason: "Reason",
    initialCode: "Existing backup code (optional)",
    request: "Request recovery",
    backupCode: "Backup code saved before this incident",
    verifyBackupCode: "Verify my backup code",
    sendEmailCode: "Receive an email verification code for independent review",
    emailCode: "Code received by email",
    verifyIdentity: "Verify my identity",
    identityVerified: "Identity verified. An independent platform approver must now approve the request.",
    prepare: "Prepare secure confirmation",
    confirm: "Confirm recovery and replace my old factor",
    revoked: "The factor has been revoked. Sign in with your password to link the new authenticator.",
    enroll: "Link my new authenticator",
    qr: "Temporary QR code to link your new authenticator",
    newCode: "Code from your new authenticator",
    verifyNew: "Verify and restore my access",
    back: "Return to my workspace",
    generate: "Generate new backup codes",
    resetEnrollment: "Restart enrollment if the QR code is lost",
    complete: "Finish after verifying the new factor",
    resume: "Resume with a new verification",
    reconcile: "Check the result and resume",
    codes: "My backup codes",
    review: "Independent platform review",
    storage: "Store these codes securely. Each code works once and will be displayed only once.",
    hideCodes: "I have saved my codes. Hide them",
    cancel: "Cancel recovery",
    refresh: "Refresh status",
    signIn: "Sign in again",
    signOut: "Sign out",
  },
  reasons: {
    LOST_AUTHENTICATOR: "Lost authenticator app",
    PHONE_CHANGED: "Changed phone",
    FACTOR_INACCESSIBLE: "Factor unavailable",
  },
  codes: {
    title: "Backup codes",
    subtitle: "Prepare for future recovery before you lose access to your authenticator.",
    guidance: "Each code works once. Store the codes securely outside this browser. You need to create them before the incident to use them as recovery proof.",
    totp: "Current code from your authenticator app",
    generate: "Generate or replace my codes",
    revoke: "Revoke unused codes",
    rejected: "Code verification was rejected. Check your authenticator and try again.",
    generated: "Your old codes have been revoked. Save the new codes in a secure place now.",
    revoked: "All unused backup codes have been revoked.",
    hideWarning: "Displayed once. Store these codes securely.",
    hide: "I have saved my codes. Hide them",
    workspace: "My workspace",
    recover: "Recover my access",
  },
  review: {
    title: "Recovery review",
    subtitle: "An independent platform approver must approve the request.",
    guidance: "Review requires an independently verified identity and an existing platform permission.",
    totp: "Current code from your authenticator app",
    load: "Verify my permission and load requests",
    mfaRejected: "MFA verification was rejected. Check the code in your authenticator.",
    approvalRejected: "Approval denied. Check your permission and whether identity verification is complete.",
    approved: "Approval recorded in the audit log. The security delay still applies.",
    reviewDenied: "Review requires an authorized independent platform approver and recent MFA verification.",
    empty: "No requests to review.",
    unavailable: "Review is unavailable. Refresh the status before making another request.",
    request: "Request",
    otherReason: "Account recovery",
    requestedAt: "Request date",
    identityVerified: "Identity verified through the existing channel",
    identityMissing: "Identity verification is still missing",
    approve: "Approve with a new MFA verification",
    back: "Return to my workspace",
  },
};

export type RecoveryUiFailure = keyof typeof fr.failure;

const enStates: Readonly<Record<string, {title: string; detail: string}>> = {
  LOADING: {title: "Checking your recovery", detail: "Reading your account’s recovery status…"},
  UNAVAILABLE: {title: "Status temporarily unavailable", detail: "Refresh the status or sign in again to confirm which actions are available."},
  NONE: {title: "Recover access", detail: "Your password is still required. You will need recovery proof or independent verification."},
  REQUESTED: {title: "Request recorded", detail: "Use a backup code saved before this incident, or verify your email for independent review."},
  WAITING_SECURITY_DELAY: {title: "Security delay in progress", detail: "Recovery is authorized. Access stays suspended during the delay shown."},
  AUTHORIZED: {title: "Verification authorized", detail: "You can continue secure recovery."},
  CHALLENGE_ISSUED: {title: "Confirm recovery", detail: "The confirmation is personal and valid for ten minutes. You can use it once."},
  REVOKING: {title: "Securing your account", detail: "The change is in progress. Check its status before submitting another request."},
  REENROLLMENT_REQUIRED: {title: "Set up your new authenticator", detail: "Sign in with your password if needed, then link the new authenticator app."},
  NEW_FACTOR_PENDING: {title: "Verify the new code", detail: "Enter the code from your new authenticator. Access stays suspended until you verify it."},
  NEW_FACTOR_VERIFIED: {title: "Verification successful", detail: "Finishing secure recovery."},
  COMPLETED: {title: "Access restored", detail: "Your new factor is verified. Your existing permissions still apply."},
  CANCELLED: {title: "Recovery cancelled", detail: "A new verification is required to resume recovery."},
  EXPIRED: {title: "Request expired", detail: "Recovery is suspended. Start a new secure verification."},
  FAILED: {title: "Check the recovery result", detail: "Access is still suspended. Verify the uncertain operation before continuing."},
};

export function getRecoveryUiCopy(language: string): typeof fr {
  return language === "EN" ? en : fr;
}

export function recoveryStateCopy(state: string, language: string) {
  if (language !== "EN") return recoveryMessage(state);
  return Object.hasOwn(enStates, state) ? enStates[state] : enStates.FAILED;
}

export function recoveryUiFailure(status: number): RecoveryUiFailure {
  if (status === 401) return "session";
  if (status === 403 || status === 404) return "restricted";
  if (status === 409) return "conflict";
  if (status === 429) return "rateLimited";
  return "unavailable";
}

export function recoveryDateLabel(value: string, language: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat(language === "EN" ? "en-GB" : "fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
