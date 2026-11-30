export type FinanceSection = "operations" | "forecast" | "aging" | "profitability";
export type FinancePresentation = "pilotage" | "analyses" | "alerts" | "summary";

/** Resolves presentation only. Module and record permissions remain independent. */
export function readFinanceWorkspace(
  mode: string,
  params: {finance_section: string; finance_view: string},
): {section: FinanceSection; presentation: FinancePresentation} {
  const requestedSection = params.finance_section || params.finance_view;
  const section = requestedSection === "forecast" && (mode === "overview" || mode === "margins")
    ? "forecast"
    : requestedSection === "aging" && mode === "collections" ? "aging"
    : requestedSection === "profitability" && mode === "margins" ? "profitability" : "operations";
  if (params.finance_view === "analyses") return {section, presentation:"analyses"};
  if (section === "profitability") return {section, presentation:"pilotage"};
  if (section === "operations") {
    return {section, presentation:params.finance_view === "alerts" ? "alerts" : "pilotage"};
  }
  return {section, presentation:params.finance_view === "pilotage" ? "pilotage" : "summary"};
}
