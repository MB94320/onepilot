export type AdminUserGrantWindow = {
 starts_at:string|null;
 ends_at:string|null;
 revoked_at:string|null;
};

export type AdminUserGrantWindowState='current'|'scheduled'|'expired'|'revoked'|'invalid';

function timestamp(value:string|null) {
 if(value===null)return null;
 const parsed=Date.parse(value);
 return Number.isFinite(parsed)?parsed:NaN;
}

/** Mirrors the canonical grant window. This labels the projection; it never replaces action-time authorization. */
export function adminUserGrantWindowState(grant:AdminUserGrantWindow,now=Date.now()):AdminUserGrantWindowState {
 if(grant.revoked_at)return 'revoked';
 const startsAt=timestamp(grant.starts_at);
 const endsAt=timestamp(grant.ends_at);
 if(startsAt===null||Number.isNaN(startsAt)||(endsAt!==null&&Number.isNaN(endsAt))||!Number.isFinite(now))return 'invalid';
 if(endsAt!==null&&endsAt<=startsAt)return 'invalid';
 if(startsAt>now)return 'scheduled';
 if(endsAt!==null&&endsAt<=now)return 'expired';
 return 'current';
}
