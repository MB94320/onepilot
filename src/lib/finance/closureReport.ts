import {financeClosurePeriodCoverage, type financeClosureReview} from "./closureReview.ts";
import type {ClosureReviewSelection, ClosureReviewState} from "./closureReviewWorkflow.ts";
import type {OnepilotPdfConfig} from "../projects/onepilotPdf.ts";

const copy = {
  FR: {
    title: "Rapport de revue du cut-off", subtitle: "Revue de gestion - données indicatives",
    context: "P6ONE Finance · Périmètre filtré de Valorisation & marges",
    source: "Source", register: "Périodes financières des projets",
    period: "Période", currency: "Devise", undated: "Lignes sans période valide",
    rows: "Lignes source", missing: "Sources incomplètes", review: "À justifier", noGap: "Sans écart indicatif",
    coverage: "Couverture mensuelle et annuelle", level: "Niveau", year: "Année", month: "Mois",
    exceptions: "Écarts et données manquantes", project: "Projet", production: "CA reconnu", invoiced: "CA facturé",
    details: "Champs manquants", status: "État de revue", unavailable: "Indisponible",
    method: "Les lignes annuelles regroupent les mêmes observations que les lignes mensuelles. Les montants gardent leur devise d’origine.",
    evidence: "Le rapport présente des pistes de rapprochement à documenter avant une validation comptable.",
  },
  EN: {
    title: "Revenue cut-off review report", subtitle: "Management review - indicative data",
    context: "P6ONE Finance · Filtered Valuation & margins scope",
    source: "Source", register: "Project financial periods",
    period: "Period", currency: "Currency", undated: "Rows without a valid period",
    rows: "Source rows", missing: "Incomplete sources", review: "Evidence required", noGap: "No indicative difference",
    coverage: "Monthly and annual coverage", level: "Level", year: "Year", month: "Month",
    exceptions: "Differences and missing data", project: "Project", production: "Recognised revenue", invoiced: "Invoiced revenue",
    details: "Missing fields", status: "Review status", unavailable: "Unavailable",
    method: "Annual and monthly rows describe the same underlying observations. Values retain their original currency.",
    evidence: "The report lists reconciliation leads that require supporting evidence before accounting approval.",
  },
} as const;

export function financeClosureReport(rows: ReturnType<typeof financeClosureReview>, language: keyof typeof copy): OnepilotPdfConfig {
  const labels = copy[language];
  const locale = language === "FR" ? "fr" : "en";
  const coverage = financeClosurePeriodCoverage(rows);
  const statuses = {missing: 0, review: 0, indicative: 0};
  const periods = new Set<string>();
  const currencies = new Set<string>();
  const exceptions = [];
  const displayAmount = new Intl.NumberFormat(locale, {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const amount = (value: number | null) => value === null ? labels.unavailable : displayAmount.format(value);
  for (const row of rows) {
    statuses[row.status]++;
    if (row.period) periods.add(row.period.slice(0, 7));
    if (row.currency) currencies.add(row.currency);
    if (row.status !== "indicative") {
      const missing = row.missingSources.map(key => key === "fae" || key === "pca" ? key.toUpperCase() : labels[key]);
      exceptions.push([
        row.projectCode || labels.unavailable, row.period?.slice(0, 7) ?? labels.unavailable,
        row.currency ?? labels.unavailable, amount(row.production), amount(row.invoiced), amount(row.fae), amount(row.pca),
        labels[row.status], missing.join(", ") || "—",
      ]);
    }
  }
  const datedPeriods = [...periods].sort();
  const period = datedPeriods.length === 0 ? labels.unavailable :
    datedPeriods.length === 1 ? datedPeriods[0] : `${datedPeriods[0]} - ${datedPeriods.at(-1)}`;
  const tables: OnepilotPdfConfig["tables"] = [];
  if (coverage.entries.length) tables.push({
    title: labels.coverage,
    columns: [labels.period, labels.level, labels.rows, labels.missing, labels.review, labels.noGap],
    columnWeights: [1, 0.8, 1, 1.2, 1, 1.3],
    rows: coverage.entries.map(entry => [
      entry.period, labels[entry.kind], entry.total, entry.missing, entry.review, entry.indicative,
    ]),
  });
  if (exceptions.length) tables.push({
    title: labels.exceptions,
    columns: [labels.project, labels.period, labels.currency, labels.production, labels.invoiced, "FAE", "PCA", labels.status, labels.details],
    columnWeights: [1, 0.8, 0.6, 1, 1, 0.8, 0.8, 1.25, 1.5],
    rows: exceptions,
  });
  return {
    brand: "p6one", language: locale, compactTables: true, title: labels.title, subtitle: labels.subtitle,
    context: `${labels.context}. ${labels.evidence} ${labels.method}`,
    filters: {[labels.source]: labels.register, [labels.period]: period,
      [labels.currency]: currencies.size ? [...currencies].sort() : labels.unavailable},
    kpis: [
      {label: labels.rows, value: rows.length}, {label: labels.review, value: statuses.review},
      {label: labels.missing, value: statuses.missing}, {label: labels.noGap, value: statuses.indicative},
      {label: labels.undated, value: coverage.undated},
    ],
    tables,
  };
}


const trackingCopy = {
  FR: {
    title: "Suivi de la revue de gestion", subtitle: "État enregistré et dernières révisions",
    context: "Cette revue opérationnelle n’emporte ni approbation ni verrouillage comptable.",
    scope: "Périmètre", project: "Projet", organization: "Organisation", period: "Période",
    current: "Revue enregistrée", revision: "Révision", state: "État", dueDate: "Échéance", updatedAt: "Date de révision (UTC)",
    planned: "Planifiée", in_review: "En cours de revue", reviewed: "Revue opérationnelle effectuée",
    reviewer: "Responsable", none: "Non attribuée", self: "Vous", other: "Autre membre",
    history: "Dernières révisions", author: "Auteur de la révision", assigned: "Membre désigné",
  },
  EN: {
    title: "Management review tracking", subtitle: "Saved review and recent revisions",
    context: "This operational review does not approve or lock the accounting close.",
    scope: "Scope", project: "Project", organization: "Organisation", period: "Period",
    current: "Saved review", revision: "Revision", state: "Status", dueDate: "Due date", updatedAt: "Revision date (UTC)",
    planned: "Planned", in_review: "In review", reviewed: "Operational review complete",
    reviewer: "Reviewer", none: "Unassigned", self: "You", other: "Another member",
    history: "Recent revisions", author: "Revision author", assigned: "Assigned member",
  },
} as const;

/** Report on one authorized, saved review. Private notes stay in the application. */
export function financeClosureTrackingReport(
  selection: ClosureReviewSelection,
  state: ClosureReviewState,
  language: keyof typeof trackingCopy,
  projectLabel?: string,
  audience: "actor" | "archive" = "actor",
): OnepilotPdfConfig | null {
  const {review, history} = state;
  if (!review || state.sourceReady === false || (selection.scope === "project" && !projectLabel)) return null;
  const labels = trackingCopy[language];
  const yearly = selection.scope === "organization" && selection.kind === "year";
  return {
    brand: "p6one", language: language === "FR" ? "fr" : "en", compactTables: true,
    title: labels.title, subtitle: labels.subtitle, context: labels.context, hideKpiHeading: true,
    filters: {
      [labels.scope]: labels[selection.scope],
      [labels.period]: selection.period.slice(0, yearly ? 4 : 7),
      ...(selection.scope === "project" && {[labels.project]: projectLabel}),
    },
    kpis: [],
    tables: [{
      title: labels.current,
      columns: [labels.revision, labels.state, labels.reviewer, labels.dueDate],
      columnWeights: [0.7, 1.8, 1, 1],
      rows: [[review.revision, labels[review.status], audience === "archive" && review.assignment !== "none" ? labels.assigned : labels[review.assignment], review.dueDate ?? "—"]],
    }, {
      title: labels.history,
      columns: [labels.revision, labels.state, labels.updatedAt, ...(audience === "actor" ? [labels.author] : [])],
      columnWeights: audience === "actor" ? [0.7, 1.8, 1.3, 1] : [0.7, 1.8, 1.3],
      rows: history.map(entry => [
        entry.revision, labels[entry.status], new Date(entry.updatedAt).toISOString().slice(0, 16).replace("T", " "), ...(audience === "actor" ? [labels[entry.updatedBySelf ? "self" : "other"]] : []),
      ]),
    }],
  };
}
