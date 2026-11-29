export const projectDedicatedViews = {
  costCurve: { fr: "Courbe en S", en: "Cost S-curve" },
  capacity: { fr: "Charge et capacité", en: "Workload and capacity" },
  riskMatrix: { fr: "Matrice des risques", en: "Risk matrix" },
} as const;

export type ProjectDedicatedView = keyof typeof projectDedicatedViews;

export function availableProjectDedicatedViews(mode: string): ProjectDedicatedView[] {
  return mode === "portfolio" || mode === "performance"
    ? ["costCurve", "capacity", "riskMatrix"]
    : [];
}

export function readProjectDedicatedView(mode: string, value: string | null): ProjectDedicatedView | undefined {
  return availableProjectDedicatedViews(mode).find(view => view === value);
}
