export type FinanceSection = "operations" | "production" | "cutoff" | "forecast" | "aging" | "profitability" | "time-costs" | "controls" | "delivery" | "billing-requests" | "billing-invoices" | "cash-projection" | "cash-schedule" | "follow-ups" | "expense-tracking";
export type FinancePresentation = "pilotage" | "analyses" | "alerts" | "summary";

/** Resolves presentation only. Module and record permissions remain independent. */
export function readFinanceWorkspace(
  mode: string,
  params: {finance_section: string; finance_view: string},
): {section: FinanceSection; presentation: FinancePresentation} {
  const supportedControls = ["cash", "expenses", "billing", "collections", "margins"].includes(mode);
  const legacyControls = (!params.finance_section || params.finance_section === "operations") && params.finance_view === "alerts";
  const requestedSection = supportedControls && legacyControls ? "controls" : params.finance_section || params.finance_view;
  const projectFinance = mode === "overview" || mode === "margins";
  const businessSections: Record<string, readonly FinanceSection[]> = {
    billing: ["billing-requests", "billing-invoices"], cash: ["cash-projection", "cash-schedule"],
    collections: ["follow-ups"], expenses: ["expense-tracking"],
  };
  const businessSection = businessSections[mode]?.find(item => item === requestedSection);
  const section: FinanceSection = businessSection ?? ( requestedSection === "time-costs" && mode === "margins" ? "time-costs"
    : requestedSection === "delivery" && mode === "billing" ? "delivery"
    : requestedSection === "controls" && supportedControls ? "controls"
    : projectFinance && (requestedSection === "production" || requestedSection === "cutoff" || requestedSection === "forecast")
    ? requestedSection
    : requestedSection === "aging" && mode === "collections" ? "aging"
    : requestedSection === "profitability" && mode === "margins" ? "profitability" : "operations");
  if (businessSection || section === "time-costs" || section === "delivery") return {section, presentation: "summary"};
  if (section === "controls") return {section, presentation: "alerts"};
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
