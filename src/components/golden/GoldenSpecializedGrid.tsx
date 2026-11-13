"use client";

import { useRef, type ReactNode } from "react";
import { P6FullscreenSurface } from "@/components/p6/P6FullscreenSurface";
import { P6TableToolbar } from "@/components/p6/P6TableToolbar";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import { goldenPanelClassName } from "./GoldenPage";

import "./golden.css";

export function GoldenSpecializedGrid({ label, children, resultCount, variant = "matrix", minWidthClassName = "min-w-[1600px]" }: Readonly<{ label: string; children: ReactNode; resultCount?: number; variant?: "matrix" | "editable-grid"; minWidthClassName?: string }>) {
  const target = useRef<HTMLElement>(null);
  const viewportClassName = variant === "editable-grid" ? "h-[480px]" : "h-[360px]";
  const grid = <div data-golden-specialized-grid data-business-variant={variant} data-p6-table-body style={{ background: "var(--p6-table-background)", borderColor: "var(--p6-table-border)" }} className={`${viewportClassName} overflow-auto rounded-xl border focus-within:border-indigo-400`}><table aria-label={label} className={`golden-table w-full ${minWidthClassName} border-separate border-spacing-0 text-left text-xs`}>{children}</table></div>;
  if (variant === "editable-grid") return grid;
  return <P6FullscreenSurface surfaceRef={target} className={`p6-data-table p-4 ${goldenPanelClassName}`}>
    <P6TableToolbar title={label} summary={resultCount === undefined ? undefined : `${resultCount} résultats`} actions={<ProjectVisualActions targetRef={target} label={label} fileName="p6-matrix" />} />
    {grid}
  </P6FullscreenSurface>;
}
