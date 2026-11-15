"use client";

import { use, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleMinus, Clock3, FileArchive, FileLock2, PencilLine, Search, ShieldCheck, Trash2 } from "lucide-react";
import { GoldenBlock, GoldenFilterBlock, GoldenFormSection, goldenInputClassName, goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { GoldenTable, type GoldenColumn } from "@/components/golden/GoldenTable";
import { P6Button, P6CardGrid, P6CoverageNotice, P6Drawer, P6EmptyState, P6EntityCard, P6KpiCard, P6KpiGrid, P6PageHeader, P6PageShell, P6PropertyGrid, P6SemanticBadge } from "@/components/p6/P6Primitives";
import { P6FormFooter } from "@/components/p6/P6FormFooter";
import { useP6CanonicalDirtyGuard } from "@/components/p6/useP6DirtyGuard";
import { useWorkspaceQuery } from "@/components/p6/useWorkspaceQuery";
import AccountSectionTabs from "@/components/profile/AccountSectionTabs";
import PageHelp from "@/components/ui/PageHelp";
import { useAuth } from "@/lib/AuthContext";
import { formatP6DateTime, formatP6Number } from "@/lib/p6-ui/formatters";
import { useShellLanguage } from "@/lib/p6-ui/shellCopy";
import { canSubmitPrivacyRequest, privacyProfileReturnHref, privacySubmissionCandidate, privacySubmissionRequestId, privacyRequestTypes, validPrivacyReason, type PrivacyRequestType, type PrivacySubmissionAttempt } from "@/lib/profile/privacyRequest";
import { createClient } from "@/lib/supabase/client";
import {privacyRequestDetailKey,readPrivacyRequestDetail,readPrivacyRequestHistory,requestedPrivacyRequestId} from "@/lib/profile/privacyRequestDetail";
import { getAccountPrivacyCopy } from "./accountPrivacyCopy";

const icons = { export: FileArchive, rectification: PencilLine, erasure: Trash2, anonymization: FileLock2 } as const;
const inProgress = new Set(["submitted", "in_review", "approved"]);
const scopeDefaults = { privacyStatus: "", privacyRequest: "" };
type PrivacyRequest = { id: string; request_type: string; status: string; reason: string; created_at: string; updated_at: string; handled_at: string | null };
type RetentionPolicy = { data_category: string; legal_basis: string; retention_months: number; action_after_expiry: string; status: string; scope_label: string };

export default function AccountPrivacyPage({ params }: Readonly<{ params: Promise<{ orgId: string }> }>) {
  const { orgId } = use(params);
  const auth=useAuth();
  const scopeKey=JSON.stringify([orgId,auth.organization?.id,auth.rawUser?.id,auth.isLoadingAuth]);
  return <AccountPrivacyWorkspace key={scopeKey} orgId={orgId} auth={auth} />;
}

function AccountPrivacyWorkspace({orgId,auth}:{orgId:string;auth:ReturnType<typeof useAuth>}){
  const { rawUser, organization, memberships, isLoadingAuth } = auth;
  const searchParams=useSearchParams();
  const requestSelections=searchParams.getAll('privacyRequest');
  const requestedId=requestedPrivacyRequestId(requestSelections);
  const language = useShellLanguage();
  const copy = getAccountPrivacyCopy(language);
  const locale = language === "EN" ? "en" : "fr";
  const queryClient = useQueryClient();
  const [scope, updateScope] = useWorkspaceQuery(scopeDefaults);
  const [requestType, setRequestType] = useState<PrivacyRequestType | null>(null);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<"failed" | "denied" | "checkEmpty" | "checkUnavailable" | null>(null);
  const [receipt,setReceipt]=useState<{requestId:string;tenantId:string;userId:string}|null>(null);
  const [followActivity,setFollowActivity]=useState<{scope:string;pending:boolean}|null>(null);
  const [search, setSearch] = useState("");
  const [observedRequestId, setObservedRequestId] = useState<string | null>(null);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const submitting = useRef(false);
  const receiptScope=useRef("");
  const followRequest=useRef<AbortController|null>(null);
  const uncertainSubmission = useRef<PrivacySubmissionAttempt | null>(null);
  const submissionUnconfirmed = feedback === "failed" || feedback === "checkEmpty" || feedback === "checkUnavailable";
  const organizationMatchesRoute=Boolean(organization&&(organization.id===orgId||organization.slug===orgId));
  const canSubmit = Boolean(!isLoadingAuth && rawUser && organization && organizationMatchesRoute && canSubmitPrivacyRequest(organization.id, memberships));
  const { canDiscard, confirmation } = useP6CanonicalDirtyGuard(Boolean(requestType && reason), pending);
  const tenantId = organizationMatchesRoute ? organization?.id : undefined;
  const scopeKey=JSON.stringify([tenantId,rawUser?.id,isLoadingAuth]);
  useLayoutEffect(()=>{
    receiptScope.current=scopeKey;
    return ()=>{receiptScope.current="";};
  },[scopeKey]);
  const visibleReceipt=!isLoadingAuth&&receipt?.tenantId===tenantId&&receipt?.userId===rawUser?.id?receipt:null;
  const followScope=JSON.stringify([scopeKey,visibleReceipt?.requestId,requestSelections]);
  const following=followActivity?.scope===followScope&&followActivity.pending;
  const followFailure=followActivity?.scope===followScope&&!followActivity.pending;
  useLayoutEffect(()=>()=>followRequest.current?.abort(),[followScope]);
  const queryKey = ["account-privacy", tenantId, rawUser?.id] as const;
  const query = useQuery({
    queryKey,
    enabled: Boolean(tenantId && rawUser?.id && !isLoadingAuth),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      if (!tenantId || !rawUser?.id) throw Error("PRIVACY_SCOPE_UNAVAILABLE");
      return readPrivacyRequestHistory(createClient(), tenantId, rawUser.id, signal);
    },
  });
  const canReadPrivacy = Boolean(tenantId && rawUser?.id && !isLoadingAuth);
  const retentionQuery = useQuery({
    queryKey: ["account-retention-policies", tenantId, rawUser?.id],
    enabled: canReadPrivacy,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<RetentionPolicy[]> => {
      const result = await createClient().rpc("list_my_applicable_retention_policies").abortSignal(signal);
      if (result.error || !Array.isArray(result.data)) throw Error("PRIVACY_RETENTION_UNAVAILABLE");
      return result.data;
    },
  });

  const requestLabel = (value: string) => Object.hasOwn(copy.types, value) ? copy.types[value as PrivacyRequestType] : copy.unknown;
  const statusLabel = (value: string) => Object.hasOwn(copy.statuses, value) ? copy.statuses[value as keyof typeof copy.statuses] : copy.unknown;
  const badge = (value: string) => <P6SemanticBadge label={statusLabel(value)} tone={["active", "completed", "approved"].includes(value) ? "success" : inProgress.has(value) ? "info" : value === "rejected" ? "danger" : "neutral"} />;
  const date = (value: string | null) => formatP6DateTime(value, { locale, fallback: copy.unknown });
  const number = (value: number) => formatP6Number(value, { locale });
  const historyReady = canReadPrivacy && query.isSuccess && !query.isFetching && !query.isPlaceholderData;
  const requests = historyReady ? query.data ?? [] : [];
  const userId=rawUser?.id;
  const detail=useQuery({
    queryKey:privacyRequestDetailKey(tenantId,userId,requestedId),
    enabled:Boolean(tenantId&&userId&&requestedId&&!isLoadingAuth),
    retry:false,
    staleTime:0,
    gcTime:0,
    queryFn:({signal})=>tenantId&&userId&&requestedId
      ?readPrivacyRequestDetail(createClient(),tenantId,userId,requestedId,signal)
      :Promise.resolve(null),
  });
  const readingDetail=Boolean(tenantId&&userId&&requestedId&&(detail.isPending||detail.isFetching));
  const selected=tenantId&&userId&&!isLoadingAuth&&requestedId&&detail.isSuccess&&!detail.isFetching&&!detail.isPlaceholderData
    ?detail.data:null;
  const profileReturnHref=privacyProfileReturnHref(searchParams.getAll('privacyOrigin'),selected?.id,selected?.organization_id);
  function selectRequest(id:string) {
    followRequest.current?.abort();
    setFollowActivity(null);
    updateScope({privacyRequest:id});
  }
  const closeRequest=()=>selectRequest("");
  const policies = canReadPrivacy && retentionQuery.isSuccess && !retentionQuery.isFetching && !retentionQuery.isPlaceholderData ? retentionQuery.data : null;
  const queryText = search.trim().toLocaleLowerCase(locale);
  const status = Object.hasOwn(copy.statuses, scope.privacyStatus) && scope.privacyStatus !== "active" ? scope.privacyStatus : "";
  const visible = requests.filter(row => (!status || row.status === status) &&
    [requestLabel(row.request_type), statusLabel(row.status), row.reason].some(value => value.toLocaleLowerCase(locale).includes(queryText)));
  const columns: GoldenColumn<PrivacyRequest>[] = [
    { key: "request", label: copy.request, value: row => requestLabel(row.request_type) },
    { key: "status", label: copy.status, value: row => statusLabel(row.status), render: row => badge(row.status) },
    { key: "created", label: copy.created, value: row => row.created_at, render: row => date(row.created_at) },
    { key: "updated", label: copy.updated, value: row => row.updated_at, render: row => date(row.updated_at) },
    { key: "handled", label: copy.handled, value: row => row.handled_at, render: row => date(row.handled_at) },
  ];

  const clearDraft = () => {
    uncertainSubmission.current = null;
    setRequestType(null);
    setReason("");
    setFeedback(null);
  };
  async function discardDraft() {
    if (!submitting.current && await canDiscard() && !submitting.current) clearDraft();
  }
  async function verifySubmission() {
    const attempt = uncertainSubmission.current;
    if (!attempt || !canReadPrivacy || submitting.current) return;
    submitting.current = true;
    setPending(true);
    try {
      const result = await query.refetch({ throwOnError: true });
      if (receiptScope.current !== scopeKey || uncertainSubmission.current !== attempt) return;
      if (!result.isSuccess || !result.data) {
        setFeedback("checkUnavailable");
        return;
      }
      const possibleId = privacySubmissionCandidate(attempt, result.data);
      if (!possibleId) {
        setFeedback("checkEmpty");
        return;
      }
      clearDraft();
      setObservedRequestId(possibleId);
      selectRequest(possibleId);
    } catch {
      if (receiptScope.current === scopeKey && uncertainSubmission.current === attempt) setFeedback("checkUnavailable");
    } finally {
      submitting.current = false;
      if (receiptScope.current === scopeKey) setPending(false);
    }
  }
  async function followReceipt() {
    if(!visibleReceipt||requestType||(followRequest.current&&!followRequest.current.signal.aborted))return;
    const controller=new AbortController();
    followRequest.current=controller;
    const reading={scope:followScope,pending:true};
    setFollowActivity(reading);
    try{
      const data=await readPrivacyRequestDetail(createClient(),visibleReceipt.tenantId,visibleReceipt.userId,visibleReceipt.requestId,controller.signal);
      if(controller.signal.aborted||receiptScope.current!==scopeKey)return;
      if(data){
        setFollowActivity(null);
        updateScope({privacyRequest:visibleReceipt.requestId});
      }else setFollowActivity({scope:followScope,pending:false});
    }catch{
      if(!controller.signal.aborted&&receiptScope.current===scopeKey)setFollowActivity({scope:followScope,pending:false});
    }finally{
      if(followRequest.current===controller)followRequest.current=null;
      if(controller.signal.aborted)setFollowActivity(current=>current===reading?null:current);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!requestType || !tenantId || !rawUser || !canSubmit || submitting.current || uncertainSubmission.current || !validPrivacyReason(reason)) return;
    const attempt: PrivacySubmissionAttempt = {
      tenantId, userId: rawUser.id, requestType, reason: reason.trim(),
      priorIds: historyReady ? new Set(requests.map(request => request.id)) : null,
    };
    function markUnconfirmed() {
      uncertainSubmission.current = attempt;
      setFeedback("failed");
    }
    submitting.current = true;
    setPending(true);
    setFeedback(null);
    try {
      const { data, error } = await createClient().rpc("submit_account_privacy_request", {
        p_organization_id: tenantId, p_request_type: requestType, p_reason: attempt.reason,
      });
      if(receiptScope.current!==scopeKey)return;
      const requestId=privacySubmissionRequestId(data,requestType);
      if (error?.code === "42501") {
        setFeedback("denied");
        return;
      }
      if (error || !requestId) {
        markUnconfirmed();
        return;
      }
      clearDraft();
      setReceipt({requestId,tenantId,userId:rawUser.id});
      setFollowActivity(null);
      void queryClient.invalidateQueries({ queryKey, exact: true });
    } catch {
      if (receiptScope.current === scopeKey) markUnconfirmed();
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return <P6PageShell composition={{
    navigation: <AccountSectionTabs orgId={orgId} beforeNavigate={canDiscard} />,
    header: <P6PageHeader title={copy.title} description={copy.subtitle} helpAction={<PageHelp title={copy.title} content={copy.help} />}
      actions={profileReturnHref&&<Link prefetch={false} className={goldenSecondaryButtonClassName} href={profileReturnHref}>{copy.profile.back}</Link>} />,
    form: requestType ? <P6Drawer title={copy.types[requestType]} subtitle={copy.draft} initialFocus={reasonInput} onClose={() => void discardDraft()}>
      <form onSubmit={submit} aria-busy={pending} data-p6-form data-p6-form-dirty={Boolean(reason)} className="space-y-4">
        <GoldenFormSection title={copy.reason} description={copy.reasonHelp}>
          <label className="block space-y-1 text-sm md:col-span-2">{copy.reason}
            <textarea ref={reasonInput} required minLength={8} maxLength={2000} disabled={pending || submissionUnconfirmed}
              className={`${goldenInputClassName} min-h-28 py-3`} value={reason} onChange={event => setReason(event.target.value)} />
          </label>
        </GoldenFormSection>
        {feedback && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{copy[feedback]}</p>}
        {submissionUnconfirmed && <P6Button onClick={verifySubmission} loading={pending} disabled={!canReadPrivacy}>
          {pending ? copy.followPending : copy.checkSubmission}
        </P6Button>}
        <P6FormFooter onCancel={() => void discardDraft()} busy={pending}
          disabled={submissionUnconfirmed || !canSubmit || !validPrivacyReason(reason)}
          disabledReason={submissionUnconfirmed ? copy.checkBeforeSubmit : canSubmit ? copy.reasonHelp : copy.membership} saveLabel={copy.save} />
      </form>
    </P6Drawer> : undefined,
    kpis: historyReady ? <P6KpiGrid>
      <P6KpiCard icon={FileArchive} label={copy.requests} value={number(requests.length)} description={copy.requestsScope} accent="indigo" />
      <P6KpiCard icon={Clock3} label={copy.pending} value={number(requests.filter(row => inProgress.has(row.status)).length)} description={copy.pendingDetail} tone="warning" />
      <P6KpiCard icon={CheckCircle2} label={copy.completed} value={number(requests.filter(row => row.status === "completed").length)} description={copy.completedDetail} tone="success" />
      <P6KpiCard icon={CircleMinus} label={copy.closedWithoutProcessing} value={number(requests.filter(row => row.status === "rejected" || row.status === "cancelled").length)} description={copy.closedWithoutProcessingDetail} tone="neutral" />
    </P6KpiGrid> : undefined,
    scope: historyReady ? <GoldenFilterBlock title={copy.scope} subtitle={copy.scopeDetail} resultCount={visible.length} totalCount={requests.length}
      active={Boolean(search || status)} onReset={() => { setSearch(""); updateScope({ privacyStatus: "" }); }}>
      <label className="relative block"><Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-500" />
        <input type="search" aria-label={copy.search} className={`${goldenInputClassName} pl-10`} placeholder={copy.searchPlaceholder} value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">{copy.status}
        <select className={goldenInputClassName} value={status} onChange={event => updateScope({ privacyStatus: event.target.value })}>
          <option value="">{copy.all}</option>
          {Object.keys(copy.statuses).filter(value => value !== "active").map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}
        </select>
      </label>
    </GoldenFilterBlock> : undefined,
  }}>
    {confirmation}
    {visibleReceipt&&<div className="flex flex-wrap items-center gap-3">
      <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{copy.submitted}</p>
      <P6Button onClick={()=>void followReceipt()} loading={following} disabled={Boolean(requestType)}>{following?copy.followPending:copy.follow}</P6Button>
      {followFailure&&<p role="alert" className="text-sm text-amber-800 dark:text-amber-200">{copy.followUnavailable}</p>}
    </div>}
    {readingDetail&&<p role="status" className="text-sm text-slate-600 dark:text-slate-300">{copy.followPending}</p>}
    {requestSelections.length>0&&!isLoadingAuth&&!readingDetail&&!selected&&<P6CoverageNotice title={copy.requestUnavailable} tone="warning"
      action={<div className="flex flex-wrap gap-2"><P6Button onClick={closeRequest}>{copy.backToHistory}</P6Button>
        {detail.isError&&requestedId&&tenantId&&userId&&<P6Button onClick={()=>void detail.refetch()}>{copy.retry}</P6Button>}
      </div>}>{detail.isError?copy.detailReadError:copy.requestUnavailableDetail}</P6CoverageNotice>}
    {selected&&!requestType&&<P6Drawer title={copy.detail} subtitle={requestLabel(selected.request_type)} onClose={closeRequest}>
      {selected.id === observedRequestId && <P6CoverageNotice title={copy.matchFound} tone="info">{copy.matchDetail}</P6CoverageNotice>}
      <P6PropertyGrid columns={2} items={[
        {label:copy.status,value:badge(selected.status)},
        {label:copy.created,value:date(selected.created_at)},
        {label:copy.updated,value:date(selected.updated_at)},
        {label:copy.handled,value:date(selected.handled_at)},
      ]}/>
      <section className="space-y-1">
        <h3 className="text-sm font-semibold">{copy.reason}</h3>
        <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{selected.reason||copy.unknown}</p>
      </section>
      <P6Button onClick={closeRequest}>{copy.backToHistory}</P6Button>
    </P6Drawer>}
    <section id="privacy-rights" tabIndex={-1} aria-label={copy.exercise} className="scroll-mt-24"><GoldenBlock icon={FileLock2} title={copy.exercise} subtitle={copy.exerciseDetail} semantic="information">
      {!canSubmit && <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{copy.membership}</p>}
      <div className="flex flex-wrap gap-2">{privacyRequestTypes.map(type => {
        const Icon = icons[type];
        return <P6Button key={type} onClick={() => { setRequestType(type); setReason(""); setFeedback(null); setReceipt(null); setFollowActivity(null); setObservedRequestId(null); }} disabled={!canSubmit || Boolean(requestType)||following} disabledReason={canSubmit?undefined:copy.membership}>
          <Icon aria-hidden className="h-4 w-4" />{copy.types[type]}
        </P6Button>;
      })}</div>
    </GoldenBlock></section>
    <GoldenBlock icon={Clock3} title={copy.history} semantic="operational">
      {isLoadingAuth || (canReadPrivacy && (query.isPending || query.isFetching || query.isPlaceholderData)) ? <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{copy.loading}</p>
        : !historyReady || !query.data ? <P6EmptyState title={copy.unavailable} description={copy.unavailableDetail}
          action={canReadPrivacy ? <P6Button onClick={() => { void query.refetch(); }}>{copy.retry}</P6Button> : undefined} />
        : <GoldenTable rows={visible} columns={columns} label={copy.register} emptyMessage={requests.length ? copy.noMatches : copy.empty} minWidthClassName="min-w-[580px]"
          selectedId={selected?.id} onSelect={row=>selectRequest(row.id)}/>}
    </GoldenBlock>
    <GoldenBlock icon={ShieldCheck} title={copy.retention} subtitle={copy.retentionDetail}>
      {isLoadingAuth || (canReadPrivacy && (retentionQuery.isPending || retentionQuery.isFetching || retentionQuery.isPlaceholderData))
        ? <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{copy.retentionLoading}</p>
        : !policies ? <P6CoverageNotice title={copy.retentionUnavailable} tone="warning"
          action={canReadPrivacy ? <P6Button onClick={() => { void retentionQuery.refetch(); }}>{copy.retentionRetry}</P6Button> : undefined}>{copy.retentionUnavailableDetail}</P6CoverageNotice>
        : !policies.length ? <p className="text-sm text-slate-600 dark:text-slate-300">{copy.retentionEmpty}</p>
        : <P6CardGrid>{policies.map(policy => <P6EntityCard key={`${policy.scope_label}:${policy.data_category}`} title={policy.data_category} badges={badge(policy.status)}>
          <P6PropertyGrid columns={2} items={[
            { label: copy.scopeLabel, value: policy.scope_label === "Plateforme" ? copy.platform : policy.scope_label },
            { label: copy.legalBasis, value: policy.legal_basis },
            { label: copy.duration, value: `${number(policy.retention_months)} ${copy.months}` },
            { label: copy.expiry, value: policy.action_after_expiry === "review" ? copy.policyReview : policy.action_after_expiry === "archive" ? copy.policyArchive : copy.policyOther },
          ]} />
        </P6EntityCard>)}</P6CardGrid>}
    </GoldenBlock>
  </P6PageShell>;
}
