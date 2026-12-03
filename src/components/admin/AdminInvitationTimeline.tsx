import {P6CoverageNotice,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {adminInvitationTimeline} from '@/lib/admin/adminInvitationGovernance';
import {adminInvitationCopy} from '@/lib/admin/adminInvitationWorkspaceCopy';
import {formatP6DateTime} from '@/lib/p6-ui/formatters';

export function AdminInvitationTimeline({row,language}:{row:Parameters<typeof adminInvitationTimeline>[0]&{invitation_window?:unknown};language:keyof typeof adminInvitationCopy}){
 const copy=adminInvitationCopy[language];
 const locale=language==='EN'?'en':'fr';
 const timeline=adminInvitationTimeline(row);
 return <section aria-label={copy.timeline.title} className="mt-5 space-y-2">
  <h3 className="text-sm font-semibold">{copy.timeline.title}</h3>
  <p className="text-sm text-slate-600 dark:text-slate-300">{copy.timeline.coverage}</p>
  <P6PropertyGrid columns={2} items={timeline.items.map(item=>({
   label:copy.timeline.dates[item.id],value:formatP6DateTime(item.timestamp,{locale,fallback:copy.unavailable}),
  }))}/>
  {row.invitation_window==='expired'&&<P6CoverageNotice title={copy.timeline.expired} tone="warning">{copy.timeline.expiredDetail}</P6CoverageNotice>}
  {row.invitation_window==='unknown'&&<P6CoverageNotice title={copy.timeline.unknown} tone="warning">{copy.timeline.unknownDetail}</P6CoverageNotice>}
  {(timeline.incomplete||timeline.conflicting)&&<P6CoverageNotice title={copy.timeline.incomplete} tone="warning">{copy.timeline.incompleteDescription}</P6CoverageNotice>}
 </section>;
}
