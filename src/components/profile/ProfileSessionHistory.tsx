'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Laptop } from 'lucide-react';
import { GoldenBlock, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6DataTable } from '@/components/p6/P6DataTable';
import { P6ActionMenu, P6Button, P6CoverageNotice, P6Drawer, P6EmptyState, P6PropertyGrid } from '@/components/p6/P6Primitives';
import { useWorkspaceQuery } from '@/components/p6/useWorkspaceQuery';
import { formatP6DateTime } from '@/lib/p6-ui/formatters';
import type { ProfileSession, ProfileSessionHistory as SessionHistory } from '@/lib/profile/profileContract';
import { migrateProfileSessionFilters, profileSessionInspection, profileSessionQueryDefaults, profileSessionTableKey } from '@/lib/profile/profileSessionHistory';
import { getProfileSecurityCopy } from './profileSecurityCopy';

const sessionFilterQueryKey = `table.${profileSessionTableKey}.filters`;

export function ProfileSessionHistory({history,lastSignIn,language,timeZone}:{history:SessionHistory;lastSignIn:string|null;language:string;timeZone:string}) {
 const router=useRouter();
 const [refreshing,startRefresh]=useTransition();
 const [previousHistory,setPreviousHistory]=useState<SessionHistory|null>(null);
 const searchParams=useSearchParams();
 const selection=searchParams.getAll('profile_session');
 const [,updateWorkspace]=useWorkspaceQuery(profileSessionQueryDefaults);
 const select=(id:string)=>updateWorkspace({profile_session:id});
 const {selected,showDrawer,missing}=profileSessionInspection(history,selection,refreshing);
 const copy=getProfileSecurityCopy(language);
 const locale=language==='EN'?'en':'fr';
 const format=(value:string|null)=>formatP6DateTime(value,{locale,timeZone,fallback:copy.unknown});
 const sessionLabel=(row:ProfileSession)=>row.current?copy.current:copy.other;
 const assuranceLabel=(row:ProfileSession)=>row.aal??copy.unknown;
 const legacyFilters=history.state==='ready'?searchParams.get(sessionFilterQueryKey):null;
 useEffect(()=>{
  if(!legacyFilters)return;
  const params=new URLSearchParams(window.location.search);
  if(params.get(sessionFilterQueryKey)!==legacyFilters)return;
  const migrated=migrateProfileSessionFilters(legacyFilters);
  if(!migrated)return;
  params.set(sessionFilterQueryKey,migrated);
  window.history.replaceState(null,'',`${window.location.pathname}?${params}${window.location.hash}`);
 },[legacyFilters]);
 const refreshHistory=()=>{
  setPreviousHistory(history);
  startRefresh(()=>router.refresh());
 };
 const refresh=<P6Button variant="secondary" disabled={refreshing} onClick={refreshHistory}>{refreshing?copy.refreshingSessions:copy.refreshSessions}</P6Button>;
 const signIn=<Link prefetch={false} href="/login" className={goldenSecondaryButtonClassName}>{copy.signIn}</Link>;
 return <GoldenBlock icon={Laptop} title={copy.sessions} subtitle={copy.sessionCoverage}>
  <div aria-busy={refreshing} className="space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <p className="text-sm">{copy.latest} · {format(lastSignIn)} <span className="block text-xs text-slate-600 dark:text-slate-300">{copy.sessionTimeZone} · {timeZone}</span></p>
    {history.state==='ready'&&refresh}
   </div>
   {previousHistory&&previousHistory!==history&&!refreshing&&history.state==='ready'&&<p className="sr-only" role="status">{copy.refreshDone}</p>}
   {refreshing?<p className="text-sm" role="status">{copy.refreshingSessions}</p>
    :history.state==='mfa-required'?<P6CoverageNotice title={copy.mfaRequired} tone="warning" action={signIn}>{copy.mfaRequiredDetail}</P6CoverageNotice>
    :history.state==='session-required'?<P6CoverageNotice title={copy.signInRequired} tone="warning" action={signIn}>{copy.signInRequiredDetail}</P6CoverageNotice>
    :history.state==='unavailable'?<P6CoverageNotice title={copy.unavailable} tone="warning" action={refresh}>{copy.unavailableDetail}</P6CoverageNotice>
    :<>
     {missing&&<P6CoverageNotice title={copy.missingSession} tone="warning"
      action={<P6Button onClick={()=>select('')}>{copy.backToSessions}</P6Button>}>{copy.missingSessionDetail}</P6CoverageNotice>}
     {history.rows.length===0?<P6EmptyState title={copy.noSessions}/>:<P6DataTable
      contextKey={profileSessionTableKey} label={copy.sessions} rows={history.rows} selectedId={selected?.id}
      onSelect={row=>select(row.id)} actions={row=><P6ActionMenu label={`${sessionLabel(row)} · ${format(row.created_at)}`} onView={()=>select(row.id)}/>}
      copyMode="data" exportConfig={{fileName:'p6-profile-sessions',sheetName:copy.sessions}}
      columns={[
       {key:'created_at',label:copy.login,value:row=>row.created_at,displayValue:row=>format(row.created_at),filter:{kind:'date'}},
       {key:'updated_at',label:copy.activity,value:row=>row.updated_at,displayValue:row=>format(row.updated_at),filter:{kind:'date'}},
       {key:'aal',label:copy.assurance,value:row=>row.aal??'unknown',displayValue:assuranceLabel,filter:{kind:'status',
        options:[...new Map(history.rows.map(row=>[row.aal??'unknown', {value:row.aal??'unknown',label:assuranceLabel(row)}])).values()]}},
       {key:'current',label:copy.session,value:row=>row.current?'current':'other',displayValue:sessionLabel,filter:{kind:'status',
        options:[...new Map(history.rows.map(row=>[row.current?'current':'other',{value:row.current?'current':'other',label:sessionLabel(row)}])).values()]}},
      ]}/>}
    </>}
    {showDrawer&&<P6Drawer title={copy.sessionDetails} subtitle={selected?sessionLabel(selected):undefined} onClose={()=>select('')}
      footer={<>
        <P6Button variant="secondary" onClick={()=>select('')}>{copy.backToSessions}</P6Button>
        <P6Button variant="secondary" disabled={refreshing} onClick={refreshHistory}>{copy.refreshDetail}</P6Button>
      </>}>
      {refreshing?<p role="status" className="text-sm">{copy.refreshingSessions}</p>:selected&&<P6PropertyGrid columns={2} items={[
       {label:copy.session,value:sessionLabel(selected)}, {label:copy.assurance,value:assuranceLabel(selected)},
       {label:copy.login,value:format(selected.created_at)}, {label:copy.activity,value:format(selected.updated_at)},
      ]}/>}
     </P6Drawer>}
  </div>
 </GoldenBlock>;
}
