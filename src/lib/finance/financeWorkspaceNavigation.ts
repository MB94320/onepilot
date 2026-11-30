export type FinanceSection = "operations" | "production" | "cutoff" | "forecast" | "aging" | "profitability";
export type FinancePresentation = "pilotage" | "analyses" | "alerts" | "summary";

/** Resolves presentation only. Module and record permissions remain independent. */
export function readFinanceWorkspace(
  mode: string,
  params: {finance_section: string; finance_view: string},
): {section: FinanceSection; presentation: FinancePresentation} {
  const requestedSection = params.finance_section || params.finance_view;
  const projectFinance = mode === "overview" || mode === "margins";
  const section = projectFinance && (requestedSection === "production" || requestedSection === "cutoff" || requestedSection === "forecast")
    ? requestedSection
    : requestedSection === "aging" && mode === "collections" ? "aging"
    : requestedSection === "profitability" && mode === "margins" ? "profitability" : "operations";
  if (params.finance_view === "analyses") return {section, presentation:"analyses"};
  if (section === "profitability") return {section, presentation:"pilotage"};
  if (section === "operations") {
    const showSummary = mode === "overview" &&
      (params.finance_view === "summary" || (!params.finance_view && !params.finance_section));
    return {section, presentation:showSummary?"summary":params.finance_view === "alerts" ? "alerts" : "pilotage"};
  }
  const showAlerts = section === "cutoff" && params.finance_view === "alerts";
  return {section, presentation:showAlerts?"alerts":params.finance_view === "pilotage" ? "pilotage" : "summary"};
}
