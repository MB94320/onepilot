export type RootMembership = {
  organizationId: string;
  organizationSlug?: string | null;
  status?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  suspendedAt?: string | null;
  revokedAt?: string | null;
};

export function isActiveRootMembership(row: RootMembership, now = Date.now()) {
  const status = (row.status ?? "active").trim().toLowerCase();
  return ["active", "actif", "enabled"].includes(status)
    && !row.suspendedAt
    && !row.revokedAt
    && (!row.startsAt || new Date(row.startsAt).getTime() <= now)
    && (!row.endsAt || new Date(row.endsAt).getTime() > now);
}

export function decideRootDestination(input: {
  authenticated: boolean;
  platformFounder?: boolean;
  memberships: readonly RootMembership[];
  now?: number;
}) {
  if (!input.authenticated) return "/login";
  if (input.platformFounder === true) return "/platform";
  const active = input.memberships.filter((membership) => isActiveRootMembership(membership, input.now));
  if (active.length !== 1) return "/select-organization";
  const organizationReference = active[0].organizationSlug || active[0].organizationId;
  return `/${organizationReference}/dashboard`;
}
