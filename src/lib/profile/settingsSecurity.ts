export const ownMfaOverviewKey = (userId?: string) => ['own-mfa-overview', userId] as const;

export function securityPresentation(input: {
  signedIn: boolean;
  loading: boolean;
  failed: boolean;
  overview?: {verifiedFactors: readonly unknown[]; currentLevel: string | null};
}) {
  const overview = input.overview;
  if (input.loading) return {state: 'loading', mfa: 'unknown', assurance: null} as const;
  if (!input.signedIn) return {state: 'signIn', mfa: 'unknown', assurance: null} as const;
  if (input.failed || !overview) return {state: 'unavailable', mfa: 'unknown', assurance: null} as const;
  const assurance = overview.currentLevel === 'aal2' ? 'AAL2' : overview.currentLevel === 'aal1' ? 'AAL1' : null;
  return {state: 'ready', mfa: overview.verifiedFactors.length ? 'verified' : 'unconfigured', assurance} as const;
}
