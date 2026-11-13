import { CreditCard } from 'lucide-react';
import type { ReactNode } from 'react';
import { GoldenBlock } from '@/components/golden/GoldenPage';
import { P6Button, P6CoverageNotice, P6EmptyState, P6SemanticBadge } from '@/components/p6/P6Primitives';
import type { CanonicalSubscription } from '@/lib/subscription/canonicalSubscription';
import { accountSubscriptionSummary, getAccountSubscriptionSummaryCopy } from './accountSubscriptionSummaryCopy';

export function AccountSubscriptionSummary({subscription,language,loading,error,retrying,onRetry}: {
  subscription?:CanonicalSubscription;language:string;loading:boolean;error:boolean;retrying:boolean;onRetry:()=>void;
}) {
  const copy=getAccountSubscriptionSummaryCopy(language);
  const details=!error&&subscription?.subscriptionId?accountSubscriptionSummary(subscription,language):null;
  const fields:Array<[string,ReactNode]>=details?[
    [copy.plan,<>{details.plan}{details.version&&<span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">{details.version}</span>}</>],
    [copy.status,<P6SemanticBadge {...details.status}/>],
    [copy.referencePrice,details.referencePrice], [copy.cycle,details.cycle],
    [copy.start,details.start], [copy.due,details.due], [copy.trial,details.trial], [copy.renewal,details.renewal],
  ]:[];
  return <GoldenBlock semantic="finance" icon={CreditCard} title={copy.title} subtitle={copy.subtitle}>
    {error?<P6CoverageNotice tone="warning" title={copy.unavailable} action={<P6Button onClick={onRetry} loading={retrying}>{copy.retry}</P6Button>}>{copy.unavailableDetail}</P6CoverageNotice>
      :loading?<p role="status" className="text-sm text-slate-600 dark:text-slate-300">{copy.loading}</p>
      :!details?<P6EmptyState title={copy.none} description={copy.noneDetail}/>
      :<dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{fields.map(([label,value])=><div key={label}><dt className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{value}</dd></div>)}</dl>}
  </GoldenBlock>;
}
