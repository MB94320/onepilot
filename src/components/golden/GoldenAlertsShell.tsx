import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { GoldenBlock, type GoldenBlockSemantic } from "./GoldenPage";

export type GoldenAlertColumn = Readonly<{
  key: string;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  counter?: ReactNode;
  semantic: Extract<GoldenBlockSemantic, "alert-summary" | "alert" | "recommendation">;
  content: ReactNode;
}>;

export function GoldenAlertsShell({ columns, children }: Readonly<{ columns?: readonly [GoldenAlertColumn, GoldenAlertColumn, GoldenAlertColumn]; children?: ReactNode }>) {
  return <div data-golden-alerts-shell className="grid items-stretch gap-4 xl:grid-cols-3">
    {columns?.map((column) => <GoldenBlock key={column.key} className="h-full [&>div:last-child]:h-72 [&>div:last-child]:overflow-y-auto" semantic={column.semantic} icon={column.icon} title={column.title} subtitle={column.subtitle} counter={column.counter}>{column.content}</GoldenBlock>)}
    {children}
  </div>;
}
