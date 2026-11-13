"use client";

import { GoldenTabs, goldenProjectTabs } from "@/components/golden/GoldenPage";

export type PageMode = "pilotage" | "analyse" | "alertes";
export const pageModeLabels = ["Pilotage", "Analyse", "Alertes"] as const;

export default function PageModeTabs({ value, onChange }: Readonly<{ value: PageMode; onChange: (value: PageMode) => void }>) {
  return <GoldenTabs items={goldenProjectTabs} value={value} onChange={onChange} ariaLabel="Vue métier principale" />;
}
