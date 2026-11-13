import Link from 'next/link';
import { Building2, CheckCircle2, Clock3, Users } from 'lucide-react';
import { GoldenBlock, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6Button, P6CoverageNotice, P6KpiCard, P6KpiGrid } from '@/components/p6/P6Primitives';
import { formatP6Number } from '@/lib/p6-ui/formatters';
import { accountSeatUsagePresentation, getAccountSeatUsageCopy } from './accountSeatUsageCopy';

const icons={seatsLimit:Building2,seatsUsed:Users,seatsReserved:Clock3,seatsAvailable:CheckCircle2};
const tones={seatsLimit:'info',seatsUsed:'info',seatsReserved:'warning',seatsAvailable:'success'} as const;

export function AccountSeatUsagePanel({presentation,language,adminHref,onViewSubscription,onRetry,retrying}: {
  presentation:ReturnType<typeof accountSeatUsagePresentation>;language:string;adminHref?:string;
  onViewSubscription:()=>void;onRetry:()=>void;retrying:boolean;
}) {
  const copy=getAccountSeatUsageCopy(language);
  const locale=language==='EN'?'en':'fr';
  const state=presentation.state;
  const notice=state==='ready'?null:copy.states[state];
  return <GoldenBlock semantic="operational" icon={Building2} title={copy.title} subtitle={copy.subtitle}>
    <div className="space-y-4">
      {notice&&<P6CoverageNotice title={notice.title} tone={state==='loading'?'info':'warning'} action={state==='unavailable'?<P6Button onClick={onRetry} loading={retrying}>{copy.retry}</P6Button>:undefined}>{notice.detail}</P6CoverageNotice>}
      <P6KpiGrid>{presentation.measures.map(({key,value})=><P6KpiCard key={key} icon={icons[key]}
        label={copy.measures[key].label} description={copy.measures[key].description}
        value={value===null?copy.unavailableValue:formatP6Number(value,{locale})} tone={value===null?'neutral':tones[key]}/>)}</P6KpiGrid>
      <p className="text-sm text-slate-600 dark:text-slate-300">{copy.technical}</p>
      <div className="flex flex-wrap gap-2">
        <P6Button onClick={onViewSubscription}>{copy.back}</P6Button>
        {adminHref&&<Link className={goldenSecondaryButtonClassName} href={adminHref}>{copy.admin}</Link>}
      </div>
    </div>
  </GoldenBlock>;
}
