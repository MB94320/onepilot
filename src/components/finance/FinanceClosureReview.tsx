"use client";

import {useState} from "react";
import {ChevronDown, ClipboardCheck, Scale} from "lucide-react";
import {FinanceClosureTracking} from "./FinanceClosureTracking";
import {FinanceClosureReconciliation} from "./FinanceClosureReconciliation";
import {closureReviewProjects} from "@/lib/finance/closureReviewWorkflow";
import {FinanceWorkingCapitalPreview, type FinanceWorkingCapitalScope} from "./FinanceWorkingCapitalPreview";
import OnepilotPdfButton from "@/components/projects/OnepilotPdfButton";
import {financeClosureReport} from "@/lib/finance/closureReport";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6Button, P6CoverageNotice, P6SectionCard} from "@/components/p6/P6Primitives";
import {financeClosurePeriodCoverage, financeClosureReview, financeExpectedReceipts, financeReceiptDelayScenario, financeReceiptScenarioDelays, type FinanceClosureSourceRow, type FinanceReceiptScenarioDelay} from "@/lib/finance/closureReview";
import {formatP6Currency, formatP6Date, formatP6Month} from "@/lib/p6-ui/formatters";

export type {FinanceClosureSourceRow};

const copy = {
  FR: {
    review: "Revue du cut-off",
    scope: "Exceptions du périmètre filtré. Les factures repérées sur un autre mois sont des pistes de rapprochement.",
    evidence: "Une validation de clôture exige la ligne de contrat ou de commande, la période de prestation, les justificatifs et l’allocation des factures et avoirs. Les données du registre restent indicatives.",
    empty: "Aucun écart ou montant manquant dans les périodes affichées.",
    project: "Projet", period: "Période", production: "CA reconnu", invoiced: "CA facturé", currency: "Devise",
    fae: "FAE", pca: "PCA", revenueTerms: "FAE · Factures à établir. PCA · Produits constatés d’avance.",
    status: "État de revue", missing: "Sources incomplètes", reviewState: "À justifier", missingFields: "Champs manquants",
    outputs: "Rapport et annexes", outputsHelp: "Le rapport PDF reprend la couverture et les écarts indicatifs. Téléchargez les annexes Excel depuis les deux tableaux ci-dessous selon vos droits.",
    reportUnavailable: "L’export de ce périmètre n’est pas autorisé.",
    coverageTitle: "Revue mensuelle et annuelle", coverageType: "Niveau", year: "Année", month: "Mois",
    sourceRows: "Lignes source", noGap: "Sans écart indicatif", undated: (count: number) => `Lignes sans période valide : ${count}.`,
    coverageDescription: "Lignes financières visibles dans le périmètre filtré, regroupées par année et mois. Les responsables et les échéances se renseignent dans le suivi de gestion.",
    invoiceLeads: "Factures à rapprocher", more: (count: number) => `+${count} autre(s)`, open: "Ouvrir la période",
    workingCapital: "BFR · Besoin en fonds de roulement",
    workingCapitalDescription: "Les indicateurs du cycle client sont disponibles dans leur propre périmètre.",
    customerBalance: "Créances du registre client",
    forecastTitle: "Encaissements prévus sur les créances ouvertes",
    contractSchedule: "Échéancier des créances ouvertes", contractEmpty: "Aucune créance ouverte datée dans ce périmètre.",
    contractDescription: "L’échéance contractuelle et la date d’encaissement prévue restent distinctes. Une créance peut figurer ici sans prévision enregistrée.",
    forecastDescription: "Chaque ligne présente un solde ouvert rapproché et une date prévisionnelle enregistrée. L’échéance contractuelle est affichée séparément.",
    forecastCoverage: (planned: number, unscheduled: number, unavailable: number) =>
      `${planned} prévision(s), ${unscheduled} créance(s) sans date prévisionnelle, ${unavailable} source(s) à vérifier.`,
    forecastSchedule: "Échéancier prévisionnel par mois et devise",
    forecastScheduleHelp: "Les mois suivent les dates prévisionnelles enregistrées. Les montants ne sont pas cumulés entre devises.",
    forecastAmountsUnavailable: "Au moins un total dépasse la précision prise en charge.",
    forecastItemCount: "Créances",
    forecastReview: "Dates prévisionnelles dépassées",
    forecastReviewHelp: (date: string) => "Prévisions à réexaminer à la date de référence du " + date + ".",
    forecastEmpty: "Aucune prévision documentée dans ce périmètre.",
    delayScenario: "Scénario de retard des encaissements",
    delayBaseline: "Prévisions enregistrées",
    delayDays: (days: number) => `Retard de ${days} jours`,
    delayHelp: "La simulation applique ce retard aux seules dates prévisionnelles, à partir des soldes ouverts de chaque devise.",
    delayUnavailable: "Le décalage dépasse les dates prises en charge.",
    invoiceReference: "Facture", expectedDate: "Date prévisionnelle", dueDate: "Échéance contractuelle", openBalance: "Solde à encaisser",
    operating: "BFR d’exploitation", overall: "BFR global", days: "BFR en jours de CA",
    unavailable: "Non calculable",
    missingBalances: "Le calcul exige des soldes de clôture homogènes couvrant les stocks et encours, les dettes fournisseurs et d’exploitation, les avances et les régularisations justifiées. Les PCA et FAE indicatifs restent hors calcul.",
  },
  EN: {
    review: "Revenue cut-off review",
    scope: "Exceptions in the filtered scope. Invoices from another month are leads for reconciliation.",
    evidence: "Closing approval requires the contract or order line, service period, supporting evidence and allocation of invoices and credit notes. The register figures remain indicative.",
    empty: "No differences or missing amounts in the displayed periods.",
    project: "Project", period: "Period", production: "Recognised revenue", invoiced: "Invoiced revenue", currency: "Currency",
    fae: "FAE", pca: "PCA", revenueTerms: "FAE · Unbilled revenue. PCA · Deferred revenue.",
    status: "Review status", missing: "Incomplete sources", reviewState: "Evidence required", missingFields: "Missing fields",
    outputs: "Report and annexes", outputsHelp: "The PDF covers the review scope and indicative differences. Download Excel annexes from the two tables below if your permissions allow.",
    reportUnavailable: "You do not have export permission for this scope.",
    coverageTitle: "Monthly and annual review", coverageType: "Level", year: "Year", month: "Month",
    sourceRows: "Source rows", noGap: "No indicative difference", undated: (count: number) => `Rows without a valid period: ${count}.`,
    coverageDescription: "Visible financial rows in the filtered scope, grouped by year and month. Set reviewers and due dates in management tracking.",
    invoiceLeads: "Invoices to reconcile", more: (count: number) => `+${count} more`, open: "Open period",
    workingCapital: "BFR · Working capital requirement",
    workingCapitalDescription: "Customer cycle indicators remain available within their own scope.",
    customerBalance: "Customer register receivables",
    forecastTitle: "Expected receipts on open invoices",
    contractSchedule: "Open receivables schedule", contractEmpty: "No dated open receivables in this scope.",
    contractDescription: "Contractual due dates and expected receipt dates are separate. A receivable may appear here without a recorded forecast.",
    forecastDescription: "Each row uses a reconciled open amount and a recorded expected date. The contractual due date is displayed separately.",
    forecastCoverage: (planned: number, unscheduled: number, unavailable: number) =>
      `${planned} planned receipt(s), ${unscheduled} receivable(s) without an expected date, ${unavailable} source(s) to verify.`,
    forecastSchedule: "Collection schedule by month and currency",
    forecastScheduleHelp: "Months use the recorded expected dates. Amounts stay separate by currency.",
    forecastAmountsUnavailable: "At least one total exceeds the supported precision.",
    forecastItemCount: "Receivables",
    forecastReview: "Past expected dates",
    forecastReviewHelp: (date: string) => "Forecasts requiring review as of " + date + ".",
    forecastEmpty: "No documented collection expectations in this scope.",
    delayScenario: "Collection delay scenario",
    delayBaseline: "Recorded forecasts",
    delayDays: (days: number) => `${days}-day delay`,
    delayHelp: "The scenario applies this delay to expected dates using the open balances in each currency.",
    delayUnavailable: "The delay exceeds the supported date range.",
    invoiceReference: "Invoice", expectedDate: "Expected collection date", dueDate: "Contractual due date", openBalance: "Open balance",
    operating: "Operating BFR", overall: "Total BFR", days: "BFR in revenue days",
    unavailable: "Not computable",
    missingBalances: "This calculation requires comparable closing balances for inventories, work in progress, supplier and operating liabilities, advances and reconciled adjustments. Indicative PCA and FAE are excluded.",
  },
} as const;

type Props = {
  organizationId?: string;
  language: "FR" | "EN";
  rows: readonly FinanceClosureSourceRow[];
  contextRows: readonly FinanceClosureSourceRow[];
  onOpenPeriod?: (id: string) => void;
  showCutOff?: boolean;
  showCashCoverage?: boolean;
  cashReceiptsView?: "forecast" | "schedule";
  cashReportingDate?: string;
  workingCapitalScope?: FinanceWorkingCapitalScope;
  receivables?: string | null;
  canCopy?: boolean;
  canExport?: boolean;
};

export function FinanceClosureReview({
  language, organizationId, rows, contextRows, onOpenPeriod, showCutOff = true, showCashCoverage = false,
  receivables, workingCapitalScope, cashReceiptsView, cashReportingDate, canCopy = false, canExport = false,
}: Props) {
  const labels = copy[language];
  const [reportOpen, setReportOpen] = useState(false);
  const [receiptDelay, setReceiptDelay] = useState<FinanceReceiptScenarioDelay>(0);
  const locale = language === "EN" ? "en" : "fr";
  const expectedReceipts = showCashCoverage || cashReceiptsView ? financeExpectedReceipts(rows, contextRows) : null;
  const forecastDate = cashReportingDate ?? workingCapitalScope?.reportingDate;
  const delayDays = cashReceiptsView === "forecast" ? receiptDelay : 0;
  const scenarioSchedule = expectedReceipts ? financeReceiptDelayScenario(expectedReceipts.scheduled, delayDays, forecastDate) : [];
  const receiptSchedule = scenarioSchedule ?? [];
  const scheduleLabel = delayDays === 0 ? labels.forecastSchedule : labels.delayDays(delayDays);
  const detailedReceipts = cashReceiptsView === "schedule" && expectedReceipts
    ? [...expectedReceipts.scheduled, ...expectedReceipts.dueWithoutForecast].sort((a, b) =>
      (a.dueDate ?? a.expectedDate ?? "").localeCompare(b.dueDate ?? b.expectedDate ?? "") || a.reference.localeCompare(b.reference))
    : expectedReceipts?.scheduled ?? [];
  const allReviewRows = showCutOff ? financeClosureReview(rows, contextRows) : [];
  const reviewRows = allReviewRows.filter(row => row.status !== "indicative");
  const coverage = showCutOff ? financeClosurePeriodCoverage(allReviewRows) : null;
  const money = (amount: number | null, currency: string | null) =>
    currency ? formatP6Currency(amount, {locale, currency, precision: 2, fallback: "—"}) : "—";
  const invoiceLabels = (row: typeof reviewRows[number]) => [
    ...row.candidates.slice(0, 3).map(invoice => [
      invoice.reference, formatP6Date(invoice.date, {locale}), money(invoice.amount, row.currency),
    ].join(" · ")),
    ...(row.candidates.length > 3 ? [labels.more(row.candidates.length - 3)] : []),
  ];

  const receiptTables = expectedReceipts && <>
    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{cashReceiptsView === "schedule" ? labels.contractDescription : labels.forecastDescription}</p>
    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
      {labels.forecastCoverage(expectedReceipts.scheduled.length, expectedReceipts.unscheduled, expectedReceipts.unavailable)}
    </p>
    {cashReceiptsView === "forecast" && expectedReceipts.scheduled.length > 0 && <div className="mt-3 space-y-2">
      <div role="group" aria-label={labels.delayScenario} className="flex flex-wrap gap-2">
        {financeReceiptScenarioDelays.map(days => <P6Button key={days} aria-pressed={delayDays === days}
          variant={delayDays === days ? "primary" : "secondary"} onClick={() => setReceiptDelay(days)}>
          {days === 0 ? labels.delayBaseline : labels.delayDays(days)}
        </P6Button>)}
      </div>
      {delayDays > 0 && <p className="text-xs text-slate-600 dark:text-slate-300">{labels.delayHelp}</p>}
      {scenarioSchedule === null && <p role="status">{labels.delayUnavailable}</p>}
    </div>}
    {cashReceiptsView === "forecast" && expectedReceipts.scheduled.length === 0 && <p className="mt-2 text-sm">{labels.forecastEmpty}</p>}
    {cashReceiptsView !== "schedule" && receiptSchedule.length > 0 && <div className="mt-3 space-y-2">
      <p className="text-xs text-slate-600 dark:text-slate-300">{delayDays === 0 && labels.forecastScheduleHelp}
        {forecastDate && <> {labels.forecastReviewHelp(formatP6Date(forecastDate, {locale}))}</>}
      </p>
      {receiptSchedule.some(row => row.amount === null) && <p className="text-xs">{labels.forecastAmountsUnavailable}</p>}
      <P6DataTable contextKey="finance-expected-receipt-schedule" label={scheduleLabel}
        rows={receiptSchedule} initialDensity="compact" canCopy={canCopy} canExport={canExport}
        exportConfig={{fileName: delayDays === 0 ? "onepilot-finance-expected-receipt-schedule" : `onepilot-finance-receipt-scenario-${delayDays}d`}}
        columns={[
          {key: "month", label: labels.period, value: row => row.month,
            displayValue: row => formatP6Month(row.month + "-01", {locale})},
          {key: "currency", label: labels.currency, value: row => row.currency},
          {key: "amount", label: labels.openBalance, value: row => row.amount,
            displayValue: row => money(row.amount, row.currency)},
          {key: "count", label: labels.forecastItemCount, value: row => row.count},
          ...(forecastDate ? [{key: "review", label: labels.forecastReview, value: (row: typeof receiptSchedule[number]) => row.reviewCount}] : []),
        ]} />
    </div>}

    {cashReceiptsView !== "forecast" && (detailedReceipts.length ? <div className="mt-3">
      <P6DataTable contextKey="finance-expected-receipts" label={cashReceiptsView === "schedule" ? labels.contractSchedule : labels.forecastTitle}
        rows={detailedReceipts} initialDensity="compact" canCopy={canCopy} canExport={canExport}
        exportConfig={{fileName: "onepilot-finance-expected-receipts"}}
        actions={onOpenPeriod ? row => <P6Button onClick={() => onOpenPeriod(row.id)}>{labels.open}</P6Button> : undefined}
        columns={[
          {key: "project", label: labels.project, value: row => row.projectCode},
          {key: "invoice", label: labels.invoiceReference, value: row => row.reference},
          {key: "expectedDate", label: labels.expectedDate, value: row => row.expectedDate, displayValue: row => formatP6Date(row.expectedDate, {locale, fallback: "—"})},
          {key: "dueDate", label: labels.dueDate, value: row => row.dueDate, displayValue: row => formatP6Date(row.dueDate, {locale, fallback: "—"})},
          {key: "currency", label: labels.currency, value: row => row.currency},
          {key: "amount", label: labels.openBalance, value: row => row.amount, displayValue: row => money(row.amount, row.currency)},
        ]} />
    </div> : <p className="mt-2 text-sm">{cashReceiptsView === "schedule" ? labels.contractEmpty : labels.forecastEmpty}</p>)}
  </>;

  return <div className="space-y-4">
    {showCutOff && <P6SectionCard icon={ClipboardCheck} title={labels.review} description={labels.scope}>
      <P6CoverageNotice title={labels.missing} tone="info">
        <p>{labels.evidence}</p>
        <p className="mt-1">{labels.revenueTerms}</p>
      </P6CoverageNotice>
      {organizationId && <>
        <FinanceClosureTracking key={`${organizationId}:project`} scope="project" language={language} organizationId={organizationId} canExport={canExport}
          projects={closureReviewProjects(rows)} />
        <FinanceClosureTracking key={`${organizationId}:organization`} scope="organization" language={language} organizationId={organizationId} canExport={canExport}
          defaultMonth={coverage?.entries.find(entry => entry.kind === "month")?.period} />
        <FinanceClosureReconciliation key={organizationId} language={language} organizationId={organizationId}
          defaultMonth={coverage?.entries.find(entry => entry.kind === "month")?.period} canCopy={canCopy} canExport={canExport} />
      </>}
      {allReviewRows.length > 0 && <details className="group mt-3" onToggle={event => setReportOpen(event.currentTarget.open)}>
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
          <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />{labels.outputs}
        </summary>
        {reportOpen && <div className="mt-2 space-y-2">
          <p className="text-[13px]">{labels.outputsHelp}</p>
          {canExport ? <OnepilotPdfButton config={financeClosureReport(allReviewRows, language)}
            fileName={language === "FR" ? "p6one-rapport-revue-cut-off" : "p6one-cut-off-review-report"} />
            : <p className="text-[13px]">{labels.reportUnavailable}</p>}
        </div>}
      </details>}
      {coverage && coverage.entries.length > 0 && <details className="group mt-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
          <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />{labels.coverageTitle}
        </summary>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{labels.coverageDescription}</p>
        <div className="mt-3">
          <P6DataTable contextKey="finance-closure-period-coverage" label={labels.coverageTitle} rows={coverage.entries}
            initialDensity="compact" canCopy={canCopy} canExport={canExport} exportConfig={{fileName: "p6one-finance-closure-coverage-annex", sheetName: labels.coverageTitle}}
            columns={[
              {key: "period", label: labels.period, value: row => row.period,
                displayValue: row => row.kind === "month" ? formatP6Month(row.period, {locale}) : row.period},
              {key: "type", label: labels.coverageType, value: row => row.kind === "month" ? labels.month : labels.year},
              {key: "total", label: labels.sourceRows, value: row => row.total},
              {key: "missing", label: labels.missing, value: row => row.missing},
              {key: "review", label: labels.reviewState, value: row => row.review},
              {key: "indicative", label: labels.noGap, value: row => row.indicative},
            ]} />
        </div>
      </details>}
      {coverage && coverage.undated > 0 && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{labels.undated(coverage.undated)}</p>}
      {reviewRows.length ? <details className="group mt-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
          <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
          {labels.review} ({reviewRows.length})
        </summary>
        <div className="mt-3">
          <P6DataTable contextKey="finance-closure-review" label={labels.review} rows={reviewRows} initialDensity="compact"
            canCopy={canCopy} canExport={canExport} exportConfig={{fileName: "p6one-finance-closure-exceptions-annex", sheetName: labels.review}}
            actions={onOpenPeriod ? row => <P6Button onClick={() => onOpenPeriod(row.id)}>{labels.open}</P6Button> : undefined}
            columns={[
              {key: "project", label: labels.project, value: row => [row.projectCode, row.projectLabel].filter(Boolean).join(" · ") || "—"},
              {key: "period", label: labels.period, value: row => row.period, displayValue: row => formatP6Month(row.period, {locale, fallback: "—"})},
              {key: "currency", label: labels.currency, value: row => row.currency ?? "—"},
              {key: "production", label: labels.production, value: row => row.production, displayValue: row => money(row.production, row.currency)},
              {key: "invoiced", label: labels.invoiced, value: row => row.invoiced, displayValue: row => money(row.invoiced, row.currency)},
              {key: "fae", label: labels.fae, value: row => row.fae, displayValue: row => money(row.fae, row.currency)},
              {key: "pca", label: labels.pca, value: row => row.pca, displayValue: row => money(row.pca, row.currency)},
              {key: "status", label: labels.status, value: row => row.status === "missing" ? labels.missing : labels.reviewState},
              {key: "missing", label: labels.missingFields, value: row => row.missingSources.map(key => labels[key]).join(" · ") || "—"},
              {key: "leads", label: labels.invoiceLeads, value: row => invoiceLabels(row).join(" | ") || "—",
                render: row => <div className="space-y-1">{invoiceLabels(row).map(label => <p key={label}>{label}</p>)}</div>},
            ]} />
        </div>
      </details> : <p className="mt-3 text-sm">{labels.empty}</p>}
    </P6SectionCard>}
    {showCashCoverage && <P6SectionCard icon={Scale} title={labels.workingCapital} description={labels.workingCapitalDescription}>
      <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {([
          [labels.customerBalance, receivables ?? labels.unavailable],
          [labels.operating, labels.unavailable],
          [labels.overall, labels.unavailable],
          [labels.days, labels.unavailable],
        ] as const).map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-slate-600 dark:text-slate-300">{label}</dt>
          <dd className="text-sm font-semibold">{value}</dd>
        </div>)}
      </dl>
      <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">{labels.missingBalances}</p>
      {workingCapitalScope && <FinanceWorkingCapitalPreview key={[workingCapitalScope.organizationId, workingCapitalScope.reportingDate,
        ...workingCapitalScope.currencies].join(":")} language={language} scope={workingCapitalScope} />}
      {receiptTables && <details className="group mt-3 border-t border-slate-200 pt-2 dark:border-slate-700">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-1 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
          <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />{labels.forecastTitle}
        </summary>
        {receiptTables}
      </details>}
    </P6SectionCard>}
    {cashReceiptsView && receiptTables && <P6SectionCard icon={Scale}
      title={cashReceiptsView === "schedule" ? labels.contractSchedule : labels.forecastSchedule}>
      {receiptTables}
    </P6SectionCard>}
  </div>;
}
