"use client";
import type {ReactNode} from 'react';
import type {VerifiedSurfacePhase} from '@/lib/p6-ui/verifiedSurface';
/** Preserve an already verified surface during revalidation, never show it. */
export function P6VerifiedSurface({phase,identityKey,children}:{phase:VerifiedSurfacePhase;identityKey:string|null;children:ReactNode}) {
 if(phase==='blocked')return null;
 if(phase==='initial')return <div role="status" className="p-8">Authentification en cours…</div>;
 const checking=phase==='rechecking';
 return <div aria-busy={checking} style={{display:'contents'}}>
  {checking&&<div role="status" className="p-8">Vérification de la session…</div>}
  <div key={identityKey} hidden={checking} inert={checking} style={{display:checking?'none':'contents'}}>{children}</div>
 </div>;
}
