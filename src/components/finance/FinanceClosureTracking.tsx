"use client";

import {useState, type FormEvent} from "react";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {ChevronDown} from "lucide-react";
import {P6ExportPolicyProvider, useP6ExportPolicy} from "@/components/p6/P6ExportPolicy";
import OnepilotPdfButton from "@/components/projects/OnepilotPdfButton";
import {financeClosureTrackingReport} from "@/lib/finance/closureReport";
import {authorizeP6Export} from "@/lib/p6-ui/exportAuthorization";
import {P6Button, P6CoverageNotice} from "@/components/p6/P6Primitives";
import {FinanceClosureChecklist} from './FinanceClosureChecklist';
import {FinanceClosureArchive} from './FinanceClosureArchive';
import {createClient} from "@/lib/supabase/client";
import {formatP6Date, formatP6Month} from "@/lib/p6-ui/formatters";
import {useAuth} from "@/lib/AuthContext";
import {
  closureReviewPeriod, closureReviewRequest, closureReviewStatuses, parseClosureReviewState,
  type ClosureReviewAssignment, type ClosureReviewChanges, type ClosureReviewKind, type ClosureReviewProject,
  type ClosureReviewSelection, type ClosureReviewState, type ClosureReviewStatus,
} from "@/lib/finance/closureReviewWorkflow";

const copy = {
  FR: {
    title: "Revue de gestion de l’organisation", month: "Mois", year: "Année", period: "Période de l’organisation",
    projectTitle: "Revue mensuelle par projet", project: "Projet", needProject: "Choisissez un projet.",
    projectScope: "Le suivi porte sur un projet et un mois du périmètre affiché.",
    noProjectPeriods: "Aucune période mensuelle de projet dans le périmètre affiché.",
    sourceMissing: "La période source de ce projet n’est plus disponible.",
    projectAbsent: "La revue mensuelle de projet est indisponible sur ce serveur.",
    scope: "Le suivi s’applique à l’organisation. Les filtres projet et les écarts indicatifs sont affichés séparément.",
    accounting: "Une revue opérationnelle effectuée ne vaut ni approbation ni verrouillage comptable.",
    planned: "Planifiée", in_review: "En cours de revue", reviewed: "Revue opérationnelle effectuée", none: "Non attribuée",
    self: "Vous", other: "Autre membre", assign: "Responsable", keep: "Conserver l’attribution", claim: "Prendre en charge",
    release: "Rendre disponible", status: "État", dueDate: "Échéance", memo: "Note de suivi ou motif de réouverture",
    needPeriod: "Choisissez une période valide.", empty: "Aucune revue enregistrée pour cette période.",
    waiting: "Lecture de la revue…", absent: "Suivi de gestion indisponible sur ce serveur.",
    denied: "L’accès au suivi exige un rôle Finance habilité et une session AAL2.",
    failed: "La revue n’a pas pu être lue ou enregistrée.", readOnly: "Vous disposez d’un accès en lecture.",
    conflict: "L’attribution ou la révision a changé. Rechargez la revue avant de réessayer.",
    invalid: "Vérifiez l’attribution, l’échéance, l’état et le motif. Une revue effectuée doit avoir été entamée.",
    exportChanged: "La revue a changé. Rechargez-la avant d’exporter.",
    reload: "Recharger", save: "Enregistrer la revue", saved: "Revue enregistrée.", history: "Dernières révisions",
  },
  EN: {
    title: "Organisation management review", month: "Month", year: "Year", period: "Organisation period",
    projectTitle: "Monthly project review", project: "Project", needProject: "Choose a project.",
    projectScope: "Tracking covers one project and one month in the scope shown.",
    noProjectPeriods: "No monthly project period in the scope shown.",
    sourceMissing: "The source period for this project is no longer available.",
    projectAbsent: "Monthly project review is unavailable on this server.",
    scope: "Tracking applies to the organisation. Project filters and indicative differences are displayed separately.",
    accounting: "Completing the operational review neither approves nor locks the accounting close.",
    planned: "Planned", in_review: "In review", reviewed: "Operational review complete", none: "Unassigned",
    self: "You", other: "Another member", assign: "Reviewer", keep: "Keep assignment", claim: "Assign to me",
    release: "Release assignment", status: "Status", dueDate: "Due date", memo: "Review note or reopening reason",
    needPeriod: "Choose a valid period.", empty: "No review has been recorded for this period.",
    waiting: "Loading review…", absent: "Management review tracking is unavailable on this server.",
    denied: "Tracking requires an authorised Finance role and AAL2 session.",
    failed: "The review could not be loaded or saved.", readOnly: "You have read-only access.",
    conflict: "The assignment or revision changed. Reload the review before retrying.",
    invalid: "Check the assignment, due date, status and reason. A review must be underway before it can be marked reviewed.",
    exportChanged: "The review changed. Reload it before exporting.",
    reload: "Reload", save: "Save review", saved: "Review saved.", history: "Recent revisions",
  },
} as const;

type Language = keyof typeof copy;

const inputClass = "mt-1 block w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-[13px] dark:border-slate-600 dark:bg-slate-900";

async function requestReview(selection: ClosureReviewSelection, changes?: ClosureReviewChanges, signal?: AbortSignal) {
  const {name, args} = closureReviewRequest(selection, changes);
  const request = createClient().rpc(name as never, args as never);
  const {data, error} = await (signal ? request.abortSignal(signal) : request);
  if (error) throw new Error(error.code);
  return parseClosureReviewState(data, selection.scope);
}

function reviewError(error: Error, labels: typeof copy[Language], scope: ClosureReviewSelection["scope"]) {
  if (error.message === "42501" || error.message === "PGRST301") return labels.denied;
  if (error.message === "PGRST202" || error.message === "42883") return scope === "project" ? labels.projectAbsent : labels.absent;
  if (error.message === "PT409") return labels.conflict;
  if (error.message === "22023") return labels.invalid;
  return labels.failed;
}

function ClosureReviewEditor({language, state, pending, onSave}: {
  language: Language; state: ClosureReviewState; pending: boolean; onSave: (changes: ClosureReviewChanges) => void;
}) {
  const labels = copy[language];
  const review = state.review;
  const [status, setStatus] = useState<ClosureReviewStatus>(review?.status ?? "planned");
  const [assignment, setAssignment] = useState<ClosureReviewAssignment>("keep");
  const [dueDate, setDueDate] = useState(review?.dueDate ?? "");
  const [memo, setMemo] = useState(review?.memo ?? "");
  const responsible = assignment === "self" || (assignment === "keep" && !!review && review.assignment !== "none");
  const reviewed = review?.status === "reviewed";
  const needsReopenReason = reviewed && status === "in_review";
  const locked = reviewed && status === "reviewed";
  const invalid = (status !== "planned" && (!responsible || !dueDate)) ||
    (status === "reviewed" && !memo.trim()) ||
    (needsReopenReason && (!memo.trim() || memo.trim() === review.memo));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || invalid || locked || !state.canWrite) return;
    onSave({expectedRevision: review?.revision ?? 0, status, assignment, dueDate: dueDate || null, memo});
  };
  if (!state.canWrite) return <div className="space-y-2 text-[13px]">
    <p>{labels.readOnly}</p>
    {review ? <dl className="flex flex-wrap gap-x-6 gap-y-2">
      <div><dt>{labels.status}</dt><dd className="font-medium">{labels[review.status]}</dd></div>
      <div><dt>{labels.assign}</dt><dd className="font-medium">{labels[review.assignment]}</dd></div>
      <div><dt>{labels.dueDate}</dt><dd className="font-medium">{formatP6Date(review.dueDate, {locale: language === "EN" ? "en" : "fr", fallback: "—"})}</dd></div>
      {review.memo && <div className="min-w-0 basis-full"><dt>{labels.memo}</dt>
        <dd className="whitespace-pre-wrap break-words">{review.memo}</dd></div>}
    </dl> : <p>{labels.empty}</p>}
  </div>;
  return <form onSubmit={submit} className="space-y-3">
    {!review && <p className="text-[13px]">{labels.empty}</p>}
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-3">
      <label className="text-[13px]">{labels.status}
        <select className={inputClass} value={status} onChange={event => {
          const selected = closureReviewStatuses.find(value => value === event.target.value);
          if (selected) setStatus(selected);
        }}>
          {closureReviewStatuses.filter(value => (
            !(value === "planned" && review?.status === "reviewed") &&
            !(value === "reviewed" && (!review || review.status === "planned"))
          )).map(value => <option key={value} value={value}>{labels[value]}</option>)}
        </select>
      </label>
      <label className="text-[13px]">{labels.assign}
        <select className={inputClass} disabled={locked} value={assignment} onChange={event => {
          const selection = event.target.value;
          if (selection === "keep" || selection === "self" || selection === "release") setAssignment(selection);
        }}>
          <option value="keep">{labels.keep} · {labels[review?.assignment ?? "none"]}</option>
          {(!review || review.assignment === "none") && <option value="self">{labels.claim}</option>}
          {review?.assignment === "self" && <option value="release">{labels.release}</option>}
        </select>
      </label>
      <label className="text-[13px]">{labels.dueDate}
        <input disabled={locked} min="1900-01-01" max="2199-12-31" required={status !== "planned"} type="date" className={inputClass}
          value={dueDate} onChange={event => setDueDate(event.target.value)} />
      </label>
      <label className="text-[13px] sm:col-span-3">{labels.memo}
        <textarea disabled={locked} maxLength={2000} required={status === "reviewed" || needsReopenReason} className={inputClass}
          value={memo} onChange={event => setMemo(event.target.value)} rows={2} />
      </label>
    </fieldset>
    {invalid && <p className="text-[13px]">{labels.invalid}</p>}
    <P6Button type="submit" variant="primary" loading={pending} disabled={invalid || locked}>{labels.save}</P6Button>
  </form>;
}

function ClosurePeriodReview({language, selection, actorId, onPending, canExport, projectLabel}: {
  language: Language; selection: ClosureReviewSelection; actorId: string; onPending: (pending: boolean) => void;
  canExport: boolean; projectLabel?: string;
}) {
  const labels = copy[language];
  const cache = useQueryClient();
  const exportPolicy = useP6ExportPolicy();
  const key = ["finance-closure-review", actorId, selection];
  const query = useQuery({queryKey: key, queryFn: ({signal}) => requestReview(selection, undefined, signal),
    retry: false, gcTime: 0, refetchOnWindowFocus: true, refetchOnReconnect: true});
  const save = useMutation({
    mutationFn: (changes: ClosureReviewChanges) => requestReview(selection, changes),
    onMutate: () => onPending(true),
    onSettled: () => onPending(false),
    onSuccess: state => cache.setQueryData(key, state),
  });
  const result = save.error ?? query.error;
  const exportAllowed = canExport && exportPolicy?.allowed === true;
  const report = exportAllowed && query.data && !query.isError
    ? financeClosureTrackingReport(selection, query.data, language, projectLabel)
    : null;
  async function authorizeTrackingExport() {
    await authorizeP6Export(exportPolicy);
    const fresh = await requestReview(selection);
    if (!fresh.review || fresh.sourceReady === false || fresh.review.revision !== query.data?.review?.revision) {
      void query.refetch();
      throw new Error(labels.exportChanged);
    }
  }
  const reload = () => {
    save.reset();
    void query.refetch();
  };
  return <div className="space-y-3">
    {query.isPending && <p role="status" className="text-[13px]">{labels.waiting}</p>}
    {result && <P6CoverageNotice title={reviewError(result, labels, selection.scope)} tone="warning">
      {result.message !== "42501" && <P6Button onClick={reload} disabled={query.isFetching}>{labels.reload}</P6Button>}
    </P6CoverageNotice>}
    {query.data?.sourceReady === false && !query.isError && <p className="text-[13px]">{labels.sourceMissing}</p>}
    {query.data && !query.isError && (query.data.sourceReady !== false || query.data.review) &&
      <ClosureReviewEditor language={language} state={query.data}
      key={query.data.review?.revision ?? 0} pending={save.isPending || query.isFetching} onSave={changes => save.mutate(changes)} />}
    {save.isSuccess && <p role="status" className="text-[13px]">{labels.saved}</p>}
    {selection.scope==="organization"&&query.data?.review&&!query.isError&&<FinanceClosureChecklist
      selection={selection} actorId={actorId} revision={query.data.review.revision} language={language}
      onChanged={()=>void query.refetch()} onPending={onPending}/> }
    {report && <P6ExportPolicyProvider value={{allowed: exportAllowed, authorize: authorizeTrackingExport}}>
      <OnepilotPdfButton config={report} disabled={query.isFetching || save.isPending}
        fileName={`p6one-closure-review-${selection.scope}-${selection.period.slice(0, selection.scope === "organization" && selection.kind === "year" ? 4 : 7)}`} />
    </P6ExportPolicyProvider>}
    {selection.scope==="organization"&&query.data?.review&&!query.isError&&
      <FinanceClosureArchive key={JSON.stringify([actorId,selection,query.data.review.revision,language])}
        organizationId={selection.organizationId} actorId={actorId}
        scope={{kind:selection.kind,period:selection.period,revision:query.data.review.revision,language}}
        canArchive={query.data.canWrite&&exportAllowed} onChanged={()=>void query.refetch()}/>}
    {query.data && !query.isError && query.data.history.length > 0 && <details className="text-[13px]">
      <summary className="cursor-pointer font-medium">{labels.history}</summary>
      <ol className="mt-1 space-y-1">
        {query.data.history.map(event => <li key={event.revision}>
          {event.revision} · {labels[event.status]} · {formatP6Date(event.updatedAt, {locale: language === "FR" ? "fr" : "en"})} · {labels[event.updatedBySelf ? "self" : "other"]}
        </li>)}
      </ol>
    </details>}
  </div>;
}

type FinanceClosureTrackingProps = {language: Language; organizationId: string; canExport: boolean} & (
  {scope: "organization"; defaultMonth?: string} | {scope: "project"; projects: readonly ClosureReviewProject[]}
);

export function FinanceClosureTracking(props: FinanceClosureTrackingProps) {
  const {language, organizationId, scope} = props;
  const labels = copy[language];
  const {rawUser} = useAuth();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [kind, setKind] = useState<ClosureReviewKind>("month");
  const defaultMonth = props.scope === "organization" ? props.defaultMonth ?? "" : "";
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(defaultMonth.slice(0, 4));
  const [projectId, setProjectId] = useState<string>();
  const [projectMonth, setProjectMonth] = useState("");
  const project = props.scope === "project"
    ? props.projects.find(item => item.id === projectId) ?? (projectId === undefined && props.projects.length === 1 ? props.projects[0] : undefined)
    : undefined;
  const selectedMonth = project?.months.includes(projectMonth) ? projectMonth : project?.months[0] ?? "";
  const period = scope === "project"
    ? closureReviewPeriod("month", selectedMonth)
    : closureReviewPeriod(kind, kind === "month" ? month : year);
  const selection: ClosureReviewSelection | null = !period ? null
    : scope === "organization" ? {organizationId, scope, kind, period}
    : project ? {organizationId, scope, projectId: project.id, period} : null;
  const locale = language === "FR" ? "fr" : "en";

  return <details className="group mt-3" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
      <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />{scope === "project" ? labels.projectTitle : labels.title}
    </summary>
    {open && <div className="mt-2 space-y-2">
      <p className="text-[13px] text-slate-600 dark:text-slate-300">{scope === "project" ? labels.projectScope : labels.scope} {labels.accounting}</p>
      {props.scope === "project" ? props.projects.length > 0 && <fieldset disabled={pending} className="grid gap-2 sm:max-w-lg sm:grid-cols-2">
        <label className="text-[13px]">{labels.project}
          <select className={inputClass} value={project?.id ?? ""} onChange={event => {
            setProjectId(event.target.value);
            setProjectMonth("");
          }}>
            <option value="">{labels.needProject}</option>
            {props.projects.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {project && <label className="text-[13px]">{labels.month}
          <select className={inputClass} value={selectedMonth} onChange={event => setProjectMonth(event.target.value)}>
            {project.months.map(item => <option key={item} value={item}>{formatP6Month(item, {locale})}</option>)}
          </select>
        </label>}
      </fieldset> : <fieldset disabled={pending} className="grid gap-2 sm:max-w-md sm:grid-cols-2">
        <label className="text-[13px]">{labels.period}
          <select className={inputClass} value={kind} onChange={event => setKind(event.target.value === "year" ? "year" : "month")}>
            <option value="month">{labels.month}</option><option value="year">{labels.year}</option>
          </select>
        </label>
        {kind === "month" ? <label className="text-[13px]">{labels.month}
          <input type="month" min="1900-01" max="2199-12" className={inputClass}
            value={month} onChange={event => setMonth(event.target.value)} />
        </label> : <label className="text-[13px]">{labels.year}
          <input type="number" min={1900} max={2199} step={1} className={inputClass}
            value={year} onChange={event => setYear(event.target.value)} />
        </label>}
      </fieldset>}
      {selection && rawUser?.id ? <ClosurePeriodReview key={JSON.stringify([rawUser.id, selection])}
        language={language} selection={selection} actorId={rawUser.id} onPending={setPending}
        canExport={props.canExport} projectLabel={project?.label} />
        : <p className="text-[13px]">{selection ? labels.denied : props.scope === "project"
          ? (props.projects.length ? labels.needProject : labels.noProjectPeriods) : labels.needPeriod}</p>}
    </div>}
  </details>;
}
