import type { ReactNode } from "react";

/** Standard charts occupy one track. Specialist charts set width="full" on the card. */
export function P6ChartGrid({ children }: { children: ReactNode }) {
  return <div data-p6-chart-grid className="p6-analytics-grid">{children}</div>;
}
