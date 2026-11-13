"use client";
import {useEffect} from "react";
import {useGoldenDiscardChanges} from '@/components/golden/GoldenPage';
import {canDiscardP6Form} from '@/lib/p6-ui/dirtyFormPolicy';

export function useP6CanonicalDirtyGuard(dirty: boolean, busy = false) {
  const {request,confirmation}=useGoldenDiscardChanges();
  const canDiscard = async () => !busy && (!dirty || await request());
  useEffect(() => {
    if (!dirty && !busy) return;
    const unload = (event: BeforeUnloadEvent) => event.preventDefault();
    const navigate = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link=event.target.closest<HTMLAnchorElement>("a[href]");
      if(!link||link.target==='_blank'||link.hasAttribute('download'))return;
      event.preventDefault();event.stopImmediatePropagation();
      if(!busy)void request().then(allowed=>{if(allowed)window.location.assign(link.href);});
    };
    window.addEventListener("beforeunload",unload);document.addEventListener("click",navigate,true);
    return () => {window.removeEventListener("beforeunload",unload);document.removeEventListener("click",navigate,true);};
  },[dirty,busy,request]);
  return {canDiscard,confirmation};
}

/** DEPRECATE_TEMPORARILY: synchronous Project editor consumers; migrate in Phase B.
 * Kept unchanged until the Commerce gate, so a Promise cannot bypass its guard.
 */
export function useP6DirtyGuard(dirty: boolean, busy = false) {
  const canDiscard=()=>canDiscardP6Form(dirty,busy,()=>window.confirm('Quitter sans enregistrer les modifications ?'));
  useEffect(()=>{
    if(!dirty&&!busy)return;
    const unload=(event:BeforeUnloadEvent)=>event.preventDefault();
    const navigate=(event:MouseEvent)=>{
      if(!(event.target instanceof Element)||!event.target.closest('a[href]'))return;
      if(!canDiscardP6Form(dirty,busy,()=>window.confirm('Quitter sans enregistrer les modifications ?'))){event.preventDefault();event.stopPropagation();}
    };
    window.addEventListener('beforeunload',unload);document.addEventListener('click',navigate,true);
    return()=>{window.removeEventListener('beforeunload',unload);document.removeEventListener('click',navigate,true);};
  },[dirty,busy]);
  return canDiscard;
}
