"use client";

import { GoldenViewSwitch } from "@/components/golden/GoldenPage";

export type StandardView = "cards" | "table";
export const standardViewLabels = ["Cartes", "Tableau"] as const;

export default function ViewSwitcher({ value, onChange }: Readonly<{ value: StandardView; onChange: (value: StandardView) => void }>) {
  return <GoldenViewSwitch value={value} onChange={onChange} />;
}
