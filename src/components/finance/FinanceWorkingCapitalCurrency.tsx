"use client";

import {useState} from "react";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button, P6CoverageNotice} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {moneyCurrencyCodes} from "@/lib/business/money";
import {formatP6Date} from "@/lib/p6-ui/formatters";
import {validAuditReason} from "@/lib/p6-ui/reason";
import {createClient} from "@/lib/supabase/client";
import {
  canApproveWorkingCapitalPolicy, confirmedWorkingCapitalPolicy, readWorkingCapitalReportingPolicy,
  workingCapitalPolicyDocument, type WorkingCapitalPolicyOperation,
} from "@/lib/finance/workingCapitalReportingPolicy";
import type {WorkingCapitalScope} from "@/lib/finance/workingCapitalSnapshot";

const copy = {
  FR: {title: "Devise de reporting", currencyCode: "Code de devise ISO", from: "Début de validité", to: "Fin de validité (facultative)", decimals: "Décimales",
    rounding: "Arrondi", choose: "Sélectionner", halfUp: "Au demi supérieur", halfEven: "Au pair le plus proche",
    negative: "Autoriser les montants négatifs", yes: "Oui", no: "Non", propose: "Proposer la règle", approve: "Approuver la révision", reject: "Rejeter la révision",
    pending: "Proposition à approuver par un second acteur habilité.", approved: "Règle approuvée.",
    rejected: "Dernière proposition rejetée.", loading: "Lecture de la règle…",
    error: "Configuration de devise indisponible.", denied: "La règle de devise exige une session AAL2 et le droit de lecture Finance.",
    conflict: "La règle a changé. Rechargez avant de poursuivre.",
    saved: "Proposition enregistrée.", confirmed: "Révision approuvée.", reload: "Recharger",
    wrongScope: "Sélectionnez la devise et un arrêté couvert par cette proposition pour l’approuver."},
  EN: {title: "Reporting currency", currencyCode: "ISO currency code", from: "Effective from", to: "Effective until (optional)", decimals: "Decimal places",
    rounding: "Rounding", choose: "Select", halfUp: "Half up", halfEven: "Half to even",
    negative: "Allow negative amounts", yes: "Yes", no: "No", propose: "Propose policy", approve: "Approve revision", reject: "Reject revision",
    pending: "An authorised second actor must approve this proposal.", approved: "Policy approved.",
    rejected: "The latest proposal was rejected.", loading: "Loading policy…",
    error: "Reporting currency configuration is unavailable.", denied: "The currency policy requires an AAL2 session and Finance read access.",
    conflict: "The policy changed. Reload before continuing.",
    saved: "Proposal saved.", confirmed: "Revision approved.", reload: "Reload",
    wrongScope: "Select the proposal’s currency and a reporting date it covers to approve it."},
} as const;

async function readPolicy(tenant: string, signal: AbortSignal) {
  const db = createClient();
  const decision = (permission: "READ" | "WRITE" | "APPROVE") => db.rpc("p6one_authorize" as never, {
    p_organization_id: tenant, p_module_key: "finance", p_permission_key: permission, p_scope_key: "tenant", p_scope_id: null,
  } as never).abortSignal(signal);
  const [assurance, read] = await Promise.all([db.auth.mfa.getAuthenticatorAssuranceLevel(), decision("READ")]);
  if (assurance.error || read.error) throw Error("FINANCE_REPORTING_POLICY_UNAVAILABLE");
  if (assurance.data.currentLevel !== "aal2" || read.data !== true) throw Error("42501");
  const [record, write, approve] = await Promise.all([
    db.from("p6_money_configuration_versions" as never)
      .select("organization_id,kind,record_id,revision,state,document,proposed_by")
      .eq("organization_id", tenant).eq("kind", "POLICY").order("revision", {ascending: false}).limit(1).abortSignal(signal).maybeSingle(),
    decision("WRITE"), decision("APPROVE"),
  ]);
  if (record.error || write.error || approve.error) throw Error("FINANCE_REPORTING_POLICY_UNAVAILABLE");
  return {policy: readWorkingCapitalReportingPolicy(record.data, tenant), canWrite: write.data === true, canApprove: approve.data === true};
}

type Policy = ReturnType<typeof readWorkingCapitalReportingPolicy>;
type PolicyDocument = NonNullable<ReturnType<typeof workingCapitalPolicyDocument>>;
type Props = {language: keyof typeof copy; actorId: string; scope: WorkingCapitalScope; onChanged: () => void};

export function FinanceWorkingCapitalCurrency({language, actorId, scope, onChanged}: Props) {
  const labels = copy[language];
  const locale = language === "FR" ? "fr" : "en";
  const [opened, setOpened] = useState(false);
  const [currencyCode, setCurrencyCode] = useState("");
  const [from, setFrom] = useState(scope.asOf);
  const [to, setTo] = useState("");
  const [decimalPlaces, setDecimalPlaces] = useState("");
  const [rounding, setRounding] = useState("");
  const [negativeOverride, setAllowNegative] = useState<boolean | null>(null);
  const [reason, setReason] = useState("");
  const cache = useQueryClient();
  const key = ["finance-bfr-reporting-policy", actorId, scope.organizationId];
  const lookup = useQuery({queryKey: key, queryFn: ({signal}) => readPolicy(scope.organizationId, signal),
    enabled: opened, gcTime: 0, retry: false});
  const state = lookup.data;
  const policy = state?.policy ?? null;
  const allowNegative = negativeOverride ?? policy?.document.allow_negative ?? false;
  const matchingScope = !scope.currency || (policy?.document.reporting_currency === scope.currency && policy.document.effective_from <= scope.asOf
    && (!policy.document.effective_to || policy.document.effective_to >= scope.asOf));
  const effectiveCurrency = scope.currency || currencyCode;
  const proposal = workingCapitalPolicyDocument(effectiveCurrency, {from, to, decimalPlaces, rounding, allowNegative}, policy);
  const pending = policy?.state === "DRAFT";
  const mayPropose = state?.canWrite === true && !pending;
  const mayReview = matchingScope && canApproveWorkingCapitalPolicy(policy, actorId, state?.canApprove === true);
  const coversDate = proposal && (!scope.currency || (proposal.effective_from <= scope.asOf && (!proposal.effective_to || proposal.effective_to >= scope.asOf)));
  const mutation = useMutation({
    mutationFn: async ({operation, requested, current}: {operation: WorkingCapitalPolicyOperation; requested: PolicyDocument | null; current: Policy}) => {
      const allowed = operation === "DRAFT" ? mayPropose && requested && coversDate : mayReview;
      if (!allowed || !validAuditReason(reason)) throw Error("FINANCE_REPORTING_POLICY_UNAVAILABLE");
      const record = current?.recordId ?? crypto.randomUUID();
      const revision = current?.revision ?? 0;
      const result = await createClient().rpc("p6_money_configuration_command" as never, {
        p_tenant: scope.organizationId, p_record: record, p_kind: "POLICY", p_operation: operation,
        p_expected_revision: revision, p_document: requested ?? {}, p_request: crypto.randomUUID(), p_reason: reason.trim(),
      } as never);
      if (result.error) throw Error(result.error.code);
      if (!confirmedWorkingCapitalPolicy(result.data, record, revision, operation)) throw Error("FINANCE_REPORTING_POLICY_RESPONSE");
      return operation;
    },
    onSuccess: () => {
      setReason("");
      void cache.invalidateQueries({queryKey: key, exact: true});
      onChanged();
    },
  });
  const busy = mutation.isPending || lookup.isFetching;
  const error = mutation.error ?? lookup.error;

  return <details className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-700" open={opened}>
    <summary className="cursor-pointer rounded font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
      onClick={event => {
        event.preventDefault();
        setOpened(current => !current);
      }}>{labels.title}</summary>
    {opened && <>
      {lookup.isFetching && <p role="status">{labels.loading}</p>}
      {error && <P6CoverageNotice title={error.message === "42501" ? labels.denied : error.message === "40001" ? labels.conflict : labels.error} tone="warning">
        <P6Button onClick={() => {mutation.reset(); void lookup.refetch();}} disabled={busy}>{labels.reload}</P6Button>
      </P6CoverageNotice>}
      {policy && <p role="status">{policy.document.reporting_currency} · {formatP6Date(policy.document.effective_from, {locale})}
        {policy.document.effective_to ? " – " + formatP6Date(policy.document.effective_to, {locale}) : ""}
        {" · "}{policy.state === "DRAFT" ? labels.pending : policy.state === "APPROVED" ? labels.approved : labels.rejected}</p>}
      {pending && policy && <dl className="grid gap-2 sm:grid-cols-3">
        <div><dt>{labels.decimals}</dt><dd>{policy.document.decimal_places}</dd></div>
        <div><dt>{labels.rounding}</dt><dd>{policy.document.rounding === "HALF_UP" ? labels.halfUp : labels.halfEven}</dd></div>
        <div><dt>{labels.negative}</dt><dd>{policy.document.allow_negative ? labels.yes : labels.no}</dd></div>
      </dl>}
      {pending && !matchingScope && <p>{labels.wrongScope}</p>}
      {mayPropose && !lookup.isError && <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
        <legend className="font-medium">{labels.propose}{scope.currency ? ` · ${scope.currency}` : ""}</legend>
        {!scope.currency && <label>{labels.currencyCode}
          <select className={goldenInputClassName} value={currencyCode} onChange={event => setCurrencyCode(event.target.value)}>
            <option value="">{labels.choose}</option>
            {moneyCurrencyCodes.map(code => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>}
        <label>{labels.from}<input className={goldenInputClassName} type="date" value={from} max={scope.currency ? scope.asOf : undefined} onChange={event => setFrom(event.target.value)} /></label>
        <label>{labels.to}<input className={goldenInputClassName} type="date" value={to} min={scope.currency ? scope.asOf : from} onChange={event => setTo(event.target.value)} /></label>
        <label>{labels.decimals}<select className={goldenInputClassName} value={decimalPlaces} onChange={event => setDecimalPlaces(event.target.value)}>
          <option value="">{labels.choose}</option>{[0,1,2,3,4,5,6].map(value => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <label>{labels.rounding}<select className={goldenInputClassName} value={rounding} onChange={event => setRounding(event.target.value)}>
          <option value="">{labels.choose}</option><option value="HALF_UP">{labels.halfUp}</option><option value="HALF_EVEN">{labels.halfEven}</option>
        </select></label>
        <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" checked={allowNegative} onChange={event => setAllowNegative(event.target.checked)} />{labels.negative}</label>
      </fieldset>}
      {(mayPropose || mayReview) && !lookup.isError && <div className="space-y-2">
        <P6ReasonField value={reason} onChange={setReason} disabled={busy} />
        {mayPropose && <P6Button type="button" disabled={busy || !!error || !coversDate || !validAuditReason(reason)}
          onClick={() => mutation.mutate({operation: "DRAFT", requested: proposal, current: policy})}>{labels.propose}</P6Button>}
        {mayReview && <div className="flex flex-wrap gap-2">
          <P6Button type="button" disabled={busy || !!error || !validAuditReason(reason)}
            onClick={() => mutation.mutate({operation: "APPROVE", requested: null, current: policy})}>{labels.approve}</P6Button>
          <P6Button type="button" disabled={busy || !!error || !validAuditReason(reason)}
            onClick={() => mutation.mutate({operation: "REJECT", requested: null, current: policy})}>{labels.reject}</P6Button>
        </div>}
      </div>}
      {mutation.isSuccess && <p role="status">{
        {DRAFT: labels.saved, APPROVE: labels.confirmed, REJECT: labels.rejected}[mutation.data]
      }</p>}
    </>}
  </details>;
}
