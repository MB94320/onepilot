export const RECOVERY_ACTIONS = ['start','state','authorize-code','identity-start','identity-verify','review','approve',
  'challenge','verify-challenge','enroll','reset-enrollment','verify-factor','complete','cancel','resume','reconcile','timeline',
  'codes-status','codes-generate','codes-revoke','reauthenticate'] as const;
export type RecoveryAction = typeof RECOVERY_ACTIONS[number];
export const RECOVERY_MESSAGES: Readonly<Record<string, { title: string; detail: string }>> = {
  LOADING: { title: 'Vérification de votre récupération', detail: 'Lecture de l’état sécurisé de votre compte…' },
  UNAVAILABLE: { title: 'État momentanément indisponible', detail: 'Aucune nouvelle opération n’est présumée autorisée. Actualisez l’état ou reconnectez-vous.' },
  NONE: { title: 'Récupérer votre accès', detail: 'Votre mot de passe reste nécessaire. Une preuve de récupération ou une vérification indépendante sera demandée.' },
  REQUESTED: { title: 'Demande enregistrée', detail: 'Utilisez un code de secours conservé avant cet incident, ou vérifiez votre e-mail pour une revue indépendante.' },
  WAITING_SECURITY_DELAY: { title: 'Délai de sécurité en cours', detail: 'Votre récupération est autorisée. Les accès métier restent suspendus pendant le délai indiqué.' },
  AUTHORIZED: { title: 'Vérification autorisée', detail: 'Vous pouvez poursuivre la récupération sécurisée.' },
  CHALLENGE_ISSUED: { title: 'Confirmer la récupération', detail: 'La confirmation est personnelle, valable dix minutes et utilisable une seule fois.' },
  REVOKING: { title: 'Sécurisation du compte', detail: 'La modification est en cours. Ne renvoyez pas une seconde demande.' },
  REENROLLMENT_REQUIRED: { title: 'Configurer votre nouvelle application', detail: 'Reconnectez-vous avec votre mot de passe si nécessaire, puis associez votre nouvelle application Authenticator.' },
  NEW_FACTOR_PENDING: { title: 'Valider le nouveau code', detail: 'Saisissez le code de votre nouvelle application. Les accès restent suspendus avant cette validation.' },
  NEW_FACTOR_VERIFIED: { title: 'Vérification réussie', detail: 'Finalisation sécurisée de la récupération.' },
  COMPLETED: { title: 'Accès rétabli', detail: 'Votre nouveau facteur est vérifié. Vos habilitations métier n’ont pas changé.' },
  CANCELLED: { title: 'Récupération annulée', detail: 'Aucun accès n’est rétabli automatiquement. Une nouvelle vérification est nécessaire pour reprendre.' },
  EXPIRED: { title: 'Demande expirée', detail: 'La récupération reste suspendue. Reprenez une vérification sécurisée.' },
  FAILED: { title: 'Vérification de reprise nécessaire', detail: 'Aucun accès n’est rétabli. Une opération a un résultat incertain et doit être réconciliée avant de poursuivre.' },
};
export function recoveryMessage(state: string) {
  return Object.hasOwn(RECOVERY_MESSAGES, state) ? RECOVERY_MESSAGES[state] : RECOVERY_MESSAGES.FAILED;
}
export function isRecoveryPath(path: string) {
  return path === '/auth/recovery' || path.startsWith('/auth/recovery/') || path.startsWith('/api/mfa-recovery/')
    || ['/login','/logout','/auth/callback'].includes(path);
}
export function recoveryAction(value: string): RecoveryAction | null {
  return (RECOVERY_ACTIONS as readonly string[]).includes(value) ? value as RecoveryAction : null;
}
export function recoverySameOrigin(requestUrl: string, origin: string | null) {
  try { return origin !== null && new URL(requestUrl).origin === new URL(origin).origin; } catch { return false; }
}
export type RecoveryState = { id?: string; state: string; accountLabel?: string; readyAt?: string; securityReady?: boolean; expiresAt?: string; reason?: string; approved?: boolean; identityVerified?: boolean; alreadyOpen?: boolean };
