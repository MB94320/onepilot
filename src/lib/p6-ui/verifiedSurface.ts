/** Render lifecycle only. Never an authorization, session or permission source. */
export type VerifiedSurfacePhase='ready'|'rechecking'|'initial'|'blocked';
export function verifiedSurfacePhase(input:{checking:boolean;authenticated:boolean;identityKey:string|null;retainedIdentityKey:string|null}):VerifiedSurfacePhase {
 if(!input.checking)return input.authenticated&&Boolean(input.identityKey)?'ready':'blocked';
 return input.authenticated&&Boolean(input.identityKey)&&input.identityKey===input.retainedIdentityKey?'rechecking':'initial';
}
