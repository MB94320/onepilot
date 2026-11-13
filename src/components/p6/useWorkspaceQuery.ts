'use client';
import {useMemo} from 'react';
import {useSearchParams} from 'next/navigation';
import {readWorkspaceQuery,mergeWorkspaceQuery,type WorkspaceAliases,type WorkspaceFields} from '@/lib/p6-ui/workspaceQuery';
const emptyAliases={};
/** Explicitly opted-in page context. Never stores form drafts or authority. */
export function useWorkspaceQuery<T extends Record<string,string>>(defaults:T,aliases:WorkspaceAliases<T>=emptyAliases){
 const params=useSearchParams(),serialized=params.toString();
 const context=useMemo(()=>readWorkspaceQuery(new URLSearchParams(serialized),defaults,aliases),[serialized,defaults,aliases]);
 const update=(updates:Partial<WorkspaceFields<T>>)=>{
  const query=mergeWorkspaceQuery(new URLSearchParams(window.location.search),defaults,updates,aliases);
  window.history.replaceState(null,'',`${window.location.pathname}${query?`?${query}`:''}${window.location.hash}`);
 };
 return [context,update] as const;
}
