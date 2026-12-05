"use client";

import {useState, type ChangeEvent} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {FinanceWorkingCapitalCurrency} from "./FinanceWorkingCapitalCurrency";
import {FinanceWorkingCapitalHistory, workingCapitalHistoryQueryKey, type WorkingCapitalStatementRevision} from "./FinanceWorkingCapitalHistory";
import {P6Button, P6CoverageNotice} from "@/components/p6/P6Primitives";
import {formatP6Date, formatP6Number} from "@/lib/p6-ui/formatters";
import {useAuth} from "@/lib/AuthContext";
import {
  readWorkingCapitalSnapshotFile, workingCapitalBalanceReview, workingCapitalFromSnapshot, workingCapitalTemplate, WorkingCapitalImportError, WORKING_CAPITAL_FILE_LIMIT,
  type WorkingCapitalScope, type WorkingCapitalSnapshot,
  cashConversionSources, workingCapitalOperatingAssets, workingCapitalOperatingLiabilities, workingCapitalNonOperating,
} from "@/lib/finance/workingCapitalSnapshot";

const copy = {
  FR: {
    title: "Prévisualiser le BFR depuis un fichier",
    local: "La prévisualisation se fait dans ce navigateur. Les soldes d’import ne sont pas consolidés. Seul un enregistrement explicite transmet les soldes au serveur.",
    boundary: "Périmètre organisation uniquement, sans entité juridique. Les filtres projet et client ne s’appliquent pas au fichier.",
    noCurrency: "Aucune devise issue des périodes financières accessibles. La prévisualisation est indisponible.",
    currency: "Devise", noSelection: "Choisir une devise", date: "Date d’arrêté", format: "Format du fichier JSON",
    schema: "Version 1. Renseignez sourceDocument et balances. Chaque poste comporte category, sourceLine, amountMinor (entier en unités mineures) et treatment (reconciled ou not_applicable). Un poste non applicable exige zéro et une explication.",
    turnover: "Pour le BFR en jours de CA, ajoutez turnover avec amountMinor, from, to et sourceLine. La date to doit correspondre à la date d’arrêté.",
    cashFormat: "Pour le cycle de conversion de trésorerie, ajoutez cashConversion avec from, to et les six mesures ci-dessous. Chaque mesure comporte amountMinor et sourceLine. Les dates couvrent la même période et se terminent à l’arrêté.",
    cashConversion: "Cycle de conversion de trésorerie (jours)",
    inventoryDays: "Jours de stock", receivableDays: "Jours de créances", payableDays: "Jours de dettes",
    cashFormula: "Jours de stock + jours de créances − jours de dettes. Sans flux positif pour chaque mesure, le cycle reste indisponible.",
    averageInventory: "Stock moyen", averageTradeReceivables: "Créances clients moyennes", averageTradePayables: "Dettes fournisseurs moyennes",
    costOfSales: "Coût des ventes", creditSales: "Ventes à crédit", creditPurchases: "Achats à crédit",
    file: "Fichier JSON de soldes rapprochés (32 Kio maximum)", paste: "Coller le JSON", preview: "Prévisualiser le texte",
    download: "Télécharger le modèle JSON", template: "Renseignez les montants documentés et retirez les postes sans source.", revision: "Révision enregistrée",
    reading: "Lecture locale en cours…",
    size: "Le fichier est vide ou dépasse 32 Kio.", badJson: "Le fichier ne contient pas un objet JSON valide.",
    scope: "Le fichier doit correspondre à l’organisation, à la devise et à la date d’arrêté sélectionnées, avec legalEntityId à null.",
    invalid: "Champ d’import invalide", unreadable: "Le navigateur n’a pas pu lire le fichier.", error: "Prévisualisation indisponible", clear: "Effacer l’aperçu",
    source: "Source déclarée", result: "Résultats importés non consolidés", operating: "BFR d’exploitation au jour d’arrêté",
    overall: "BFR global au jour d’arrêté", days: "BFR d’exploitation en jours de CA",
    unavailable: "Non calculable", overflow: "Un montant dépasse la précision prise en charge.",
    balanceEvidence: "Postes et sources",
    comparison: (revision: number) => `Comparaison avec la révision ${revision} du même arrêté`,
    amountChange: "Écart du poste", notApplicable: "Non applicable", noBalance: "Poste sans source",
    turnoverEvidence: "CA de référence", evidenceEmpty: "Aucun poste documenté.",
    missingOperating: "Postes d’exploitation manquants", missingOther: "Postes hors exploitation manquants",
    inventoryAndWorkInProgress: "Stocks et encours", tradeReceivables: "Créances clients",
    supplierAdvances: "Avances fournisseurs", otherOperatingReceivables: "Autres créances d’exploitation",
    tradePayables: "Dettes fournisseurs", customerAdvances: "Avances clients",
    otherOperatingPayables: "Autres dettes d’exploitation", nonOperatingReceivables: "Créances hors exploitation",
    nonOperatingPayables: "Dettes hors exploitation",
  },
  EN: {
    title: "Preview working capital from a file",
    local: "Previewing takes place in this browser. Imported balances are unconsolidated. Balances are sent to the server only when explicitly saved.",
    boundary: "Organisation scope only, with no legal entity. Project and customer filters do not apply to the file.",
    noCurrency: "No currency is known from accessible financial periods. The preview is unavailable.",
    currency: "Currency", noSelection: "Choose a currency", date: "Reporting date", format: "JSON file format",
    schema: "Version 1. Supply sourceDocument and balances. Each balance has category, sourceLine, amountMinor (integer in minor units) and treatment (reconciled or not_applicable). A non-applicable balance needs zero and an explanation.",
    turnover: "For working capital in revenue days, add turnover with amountMinor, from, to and sourceLine. The to date must match the reporting date.",
    cashFormat: "For the cash conversion cycle, add cashConversion with from, to and the six measures below. Each measure includes amountMinor and sourceLine. All inputs cover the same period ending on the reporting date.",
    cashConversion: "Cash conversion cycle (days)",
    inventoryDays: "Inventory days", receivableDays: "Receivable days", payableDays: "Payable days",
    cashFormula: "Inventory days + receivable days − payable days. The cycle requires a positive flow for each measure.",
    averageInventory: "Average inventory", averageTradeReceivables: "Average trade receivables", averageTradePayables: "Average trade payables",
    costOfSales: "Cost of sales", creditSales: "Credit sales", creditPurchases: "Credit purchases",
    file: "JSON file of reconciled balances (32 KiB maximum)", paste: "Paste JSON", preview: "Preview text",
    download: "Download the JSON template", template: "Enter documented amounts and remove balances without a source.", revision: "Saved revision",
    reading: "Reading the file locally…",
    size: "The file is empty or exceeds 32 KiB.", badJson: "The file does not contain a valid JSON object.",
    scope: "The file must match the selected organisation, currency and reporting date, with legalEntityId set to null.",
    invalid: "Invalid import field", unreadable: "The browser could not read the file.", error: "Preview unavailable", clear: "Clear preview",
    source: "Declared source", result: "Unconsolidated imported results", operating: "Operating working capital at reporting date",
    overall: "Total working capital at reporting date", days: "Operating working capital in revenue days",
    unavailable: "Not computable", overflow: "An amount exceeds supported precision.",
    balanceEvidence: "Balances and sources",
    comparison: (revision: number) => `Comparison with revision ${revision} for the same reporting date`,
    amountChange: "Balance difference", notApplicable: "Not applicable", noBalance: "Balance without a source",
    turnoverEvidence: "Reference revenue", evidenceEmpty: "No documented balance.",
    missingOperating: "Missing operating balances", missingOther: "Missing non-operating balances",
    inventoryAndWorkInProgress: "Inventory and work in progress", tradeReceivables: "Trade receivables",
    supplierAdvances: "Supplier advances", otherOperatingReceivables: "Other operating receivables",
    tradePayables: "Trade payables", customerAdvances: "Customer advances",
    otherOperatingPayables: "Other operating payables", nonOperatingReceivables: "Non-operating receivables",
    nonOperatingPayables: "Non-operating payables",
  },
} as const;

const categories = [...workingCapitalOperatingAssets, ...workingCapitalOperatingLiabilities, ...workingCapitalNonOperating];

const inputClass = "mt-1 block w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-[13px] dark:border-slate-600 dark:bg-slate-900";

export type FinanceWorkingCapitalScope = {
  organizationId: string;
  organizationName: string;
  currencies: readonly string[];
  reportingDate: string;
};

function minorMoney(value: number | null, currency: string, locale: string, fallback: string) {
  if (value === null) return fallback;
  const formatter = new Intl.NumberFormat(locale, {style: "currency", currency});
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 0;
  const divisor = BigInt(10) ** BigInt(digits);
  const minor = BigInt(Math.abs(value));
  const major = minor / divisor;
  return formatter.formatToParts(value < 0 ? (major === BigInt(0) ? -0 : -major) : major)
    .map(part => part.type === "fraction" ? String(minor % divisor).padStart(digits, "0") : part.value).join("");
}

export function FinanceWorkingCapitalPreview({language, scope}: {language: "FR" | "EN"; scope: FinanceWorkingCapitalScope}) {
  const labels = copy[language];
  const {rawUser} = useAuth();
  const queryClient = useQueryClient();
  const locale = language === "FR" ? "fr" : "en";
  const [currency, setCurrency] = useState(scope.currencies.length === 1 ? scope.currencies[0] : "");
  const [date, setDate] = useState(scope.reportingDate);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [preview, setPreview] = useState<{snapshot: WorkingCapitalSnapshot; revision?: number; actorId?: string; comparison?: WorkingCapitalStatementRevision} | null>(null);
  const selection: WorkingCapitalScope = {organizationId: scope.organizationId, legalEntityId: null, asOf: date, currency};
  const selectionKey = JSON.stringify([rawUser?.id, scope.organizationId, date, currency]);
  const canPreview = Boolean(date && scope.currencies.includes(currency));
  const activePreview = preview && preview.snapshot.scope.asOf === date && preview.snapshot.scope.currency === currency
    && (preview.revision === undefined || preview.actorId === rawUser?.id) ? preview : null;
  const result = activePreview ? workingCapitalFromSnapshot(activePreview.snapshot, selection) : null;
  const balanceReview = activePreview ? workingCapitalBalanceReview(activePreview.snapshot, selection, activePreview.comparison?.snapshot) : [];
  const comparison = activePreview?.comparison;
  const turnover = activePreview?.snapshot.turnover;
  const cashConversionSource = activePreview?.snapshot.cashConversion;

  function clear() {
    setError(null);
    setPreview(null);
  }

  function importText(text: string, byteLength: number) {
    try {
      setPreview({snapshot: readWorkingCapitalSnapshotFile(text, byteLength, selection)});
      setPaste("");
    } catch (reason) {
      const field = reason instanceof WorkingCapitalImportError ? reason.field : "file.read";
      setError(field === "file.size" ? labels.size : field === "file.json" ? labels.badJson : field === "file.read" ? labels.unreadable :
        field === "scope" || field.startsWith("scope.") ? labels.scope : `${labels.invalid} · ${field}`);
    }
  }

  function downloadTemplate() {
    const blob = new Blob([workingCapitalTemplate(selection)], {type: "application/json"});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `p6one-bfr-${date}-${currency}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    clear();
    if (!file || !canPreview) return;
    if (file.size === 0 || file.size > WORKING_CAPITAL_FILE_LIMIT) {
      setError(labels.size);
      return;
    }
    setReading(true);
    try {
      importText(await file.text(), file.size);
    } catch {
      setError(labels.unreadable);
    } finally {
      setReading(false);
    }
  }

  return <details className="mt-3 border-t border-slate-200 pt-2 text-[13px] dark:border-slate-700">
    <summary className="cursor-pointer rounded font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">{labels.title}</summary>
    <div className="mt-2 space-y-3">
      <p>{labels.local}</p>
      <p>{scope.organizationName} · {labels.boundary}</p>
      {scope.currencies.length === 0 ? <p role="status">{labels.noCurrency}</p> : <>
        <fieldset disabled={reading} className="grid gap-2 sm:grid-cols-2">
          <label>{labels.currency}
            <select className={inputClass} value={currency} onChange={event => {clear(); setCurrency(event.target.value);}}>
              {!currency && <option value="">{labels.noSelection}</option>}
              {scope.currencies.map(code => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
          <label>{labels.date}
            <input className={inputClass} type="date" value={date}
              onChange={event => {clear(); setDate(event.target.value);}} />
          </label>
          <label className="sm:col-span-2">{labels.file}
            <input className={inputClass} type="file" accept=".json,application/json" disabled={!currency || !date}
              onChange={readImport} />
          </label>
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          <P6Button onClick={downloadTemplate} disabled={!canPreview || reading}>{labels.download}</P6Button>
          <p>{labels.template}</p>
        </div>
        <details>
          <summary className="cursor-pointer font-medium">{labels.paste}</summary>
          <label className="mt-1 block">
            {labels.paste} · JSON
            <textarea className={inputClass} rows={4} value={paste} disabled={reading}
              onChange={event => {
                const value = event.target.value;
                if (value.length > WORKING_CAPITAL_FILE_LIMIT || new TextEncoder().encode(value).byteLength > WORKING_CAPITAL_FILE_LIMIT) {
                  setError(labels.size);
                  return;
                }
                setError(null);
                setPaste(value);
              }} />
          </label>
          <P6Button className="mt-1" disabled={!canPreview || !paste.trim() || reading}
            onClick={() => {clear(); importText(paste, new TextEncoder().encode(paste).byteLength);}}>{labels.preview}</P6Button>
        </details>
        <details>
          <summary className="cursor-pointer font-medium">{labels.format}</summary>
          <p className="mt-1">{labels.schema}</p>
          <pre className="mt-1 overflow-x-auto rounded bg-slate-100 p-2 text-xs dark:bg-slate-800">{JSON.stringify({
            version: 1,
            scope: {organizationId: scope.organizationId, legalEntityId: null, asOf: date, currency},
            sourceDocument: "",
            balances: [],
          }, null, 2)}</pre>
          <p className="mt-1">{labels.turnover}</p>
          <ul className="mt-1 flex flex-wrap gap-x-3">
            {categories.map(category => <li key={category}><code>{category}</code></li>)}
          </ul>
          <p className="mt-1">{labels.cashFormat}</p>
          <ul className="mt-1 flex flex-wrap gap-x-3">
            {cashConversionSources.map(key => <li key={key}><code>{key}</code></li>)}
          </ul>
        </details>
      </>}
      {reading && <p role="status">{labels.reading}</p>}
      {error && <P6CoverageNotice title={labels.error} tone="warning">{error}</P6CoverageNotice>}
      {result && <section aria-label={labels.result} className="space-y-2 rounded border border-slate-200 p-3 dark:border-slate-700">
        <p role="status" className="font-semibold">{labels.result}</p>
        <p className="break-words">{labels.source} · {result.sourceDocument} · {formatP6Date(result.scope.asOf, {locale})} · {result.scope.currency}{activePreview?.revision ? ` · ${labels.revision} ${activePreview.revision}` : ""}</p>
        <dl className="grid gap-2 sm:grid-cols-3">
          {([
            [labels.operating, minorMoney(result.operatingMinor, result.scope.currency, locale, labels.unavailable)],
            [labels.overall, minorMoney(result.overallMinor, result.scope.currency, locale, labels.unavailable)],
            [labels.days, formatP6Number(result.operatingDays, {locale, precision: 1, fallback: labels.unavailable})],
          ] as const).map(([label, amount]) => <div key={label}><dt>{label}</dt><dd className="font-medium tabular-nums">{amount}</dd></div>)}
        </dl>
        {result.cashConversion && cashConversionSource && <section aria-label={labels.cashConversion} className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-700">
          <dl className="grid gap-2 sm:grid-cols-4">
            {([
              [labels.cashConversion, result.cashConversion.cycleDays],
              [labels.inventoryDays, result.cashConversion.inventoryDays],
              [labels.receivableDays, result.cashConversion.receivableDays],
              [labels.payableDays, result.cashConversion.payableDays],
            ] as const).map(([label, amount]) => <div key={label}>
              <dt>{label}</dt>
              <dd className="font-medium tabular-nums">{formatP6Number(amount, {locale, precision: 1, fallback: labels.unavailable})}</dd>
            </div>)}
          </dl>
          <p>{labels.cashFormula}</p>
          <p>{formatP6Date(cashConversionSource.from, {locale})} – {formatP6Date(cashConversionSource.to, {locale})}</p>
          <dl className="grid gap-2 sm:grid-cols-2">
            {cashConversionSources.map(key => <div key={key} className="min-w-0 break-words">
              <dt>{labels[key]}</dt>
              <dd>{minorMoney(cashConversionSource[key].amountMinor, currency, locale, labels.unavailable)} · {cashConversionSource[key].sourceLine}</dd>
            </div>)}
          </dl>
        </section>}
        {result.missingOperating.length > 0 && <p>{labels.missingOperating} · {result.missingOperating.map(key => labels[key]).join(", ")}</p>}
        {result.missingNonOperating.length > 0 && <p>{labels.missingOther} · {result.missingNonOperating.map(key => labels[key]).join(", ")}</p>}
        {result.overflow && <p>{labels.overflow}</p>}
        <details className="space-y-2 border-t border-slate-200 pt-2 dark:border-slate-700">
          <summary className="cursor-pointer rounded font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600">
            {labels.balanceEvidence}
          </summary>
          {comparison && <p className="break-words">{labels.comparison(comparison.revision)} · {comparison.snapshot.sourceDocument}</p>}
          {balanceReview.length ? <dl className="divide-y divide-slate-200 dark:divide-slate-700">
            {balanceReview.map(row => <div key={row.category} className="grid gap-1 py-2 sm:grid-cols-[minmax(8rem,1fr)_2fr]">
              <dt className="font-medium">{labels[row.category]}</dt>
              <dd className="min-w-0 space-y-1 break-words">
                <p>{row.selected ?
                  [minorMoney(row.selected.amountMinor, currency, locale, labels.unavailable), row.selected.sourceLine,
                    row.selected.treatment === "not_applicable" ? labels.notApplicable : null, row.selected.explanation].filter(Boolean).join(" · ")
                  : labels.noBalance}</p>
                {comparison && <p className="text-slate-600 dark:text-slate-300">
                  {labels.revision} {comparison.revision} · {row.comparison ?
                    [minorMoney(row.comparison.amountMinor, currency, locale, labels.unavailable), row.comparison.sourceLine,
                      row.comparison.treatment === "not_applicable" ? labels.notApplicable : null, row.comparison.explanation].filter(Boolean).join(" · ")
                    : labels.noBalance}
                  {row.deltaMinor !== null && <> · {labels.amountChange} {minorMoney(row.deltaMinor, currency, locale, labels.unavailable)}</>}
                </p>}
              </dd>
            </div>)}
          </dl> : <p>{labels.evidenceEmpty}</p>}
          {turnover && <p className="break-words">
            {labels.turnoverEvidence} · {minorMoney(turnover.amountMinor, currency, locale, labels.unavailable)} · {turnover.sourceLine} · {formatP6Date(turnover.from, {locale})} – {formatP6Date(turnover.to, {locale})}
          </p>}
        </details>
        <P6Button onClick={clear}>{labels.clear}</P6Button>
      </section>}
      {(canPreview || scope.currencies.length === 0) && rawUser?.id && <FinanceWorkingCapitalCurrency key={`currency:${selectionKey}`}
        language={language} actorId={rawUser.id} scope={selection}
        onChanged={() => {void queryClient.invalidateQueries({queryKey: workingCapitalHistoryQueryKey(rawUser.id, selection), exact: true});}} />}
      {canPreview && rawUser?.id && <FinanceWorkingCapitalHistory key={`history:${selectionKey}`}
        language={language} actorId={rawUser.id} scope={selection}
        formatMinor={amount => minorMoney(amount, currency, locale, labels.unavailable)}
        candidate={activePreview && !activePreview.revision && activePreview.snapshot.balances.length ? activePreview.snapshot : null}
        onOpen={(selected, latest) => {clear(); setPreview({...selected, actorId: rawUser.id, comparison: latest});}} />}
    </div>
  </details>;
}
