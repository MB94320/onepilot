'use client';
import {useCallback,useSyncExternalStore} from 'react';
import {readAuditCursor,type AuditCursor} from '@/lib/projects/auditNavigation';
const event='p6:audit-cursor';
/** Navigation only, never answers/proofs/tokens. Scope includes viewer, tenant, audit and template version. */
export function useAuditCursor(key:string|null){
 const subscribe=useCallback((listener:()=>void)=>{window.addEventListener('storage',listener);window.addEventListener(event,listener);return()=>{window.removeEventListener('storage',listener);window.removeEventListener(event,listener);};},[]);
 const snapshot=useCallback(()=>{try{return key?localStorage.getItem(key)??'':'';}catch{return '';}},[key]);
 const raw=useSyncExternalStore(subscribe,snapshot,()=>''),cursor=readAuditCursor(raw);
 const save=(next:AuditCursor)=>{if(!key)return;try{localStorage.setItem(key,JSON.stringify(next));window.dispatchEvent(new Event(event));}catch{/* The URL remains the current navigation fallback; never pretend to save business data. */}};
 return {cursor,save};
}
