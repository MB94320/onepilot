"use client";
import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from "react";
import type { OnepilotPdfTable } from "@/lib/projects/onepilotPdf";

export type ProjectPdfScope = { table: OnepilotPdfTable; ids: string[]; filters: Record<string, string[]> };
export type ProjectPdfScopes = Record<string, ProjectPdfScope>;
export const ProjectPdfScopeContext = createContext<Dispatch<SetStateAction<ProjectPdfScopes>> | null>(null);

/** Publish precisely the table export dataset, including local filters; remove it on unmount. */
export function useProjectPdfScope(key: string, scope: ProjectPdfScope, active = true) {
  const publish = useContext(ProjectPdfScopeContext);
  const serialized = JSON.stringify(scope);
  useEffect(() => {
    if (!publish || !active) return;
    publish(current => ({ ...current, [key]: JSON.parse(serialized) as ProjectPdfScope }));
    return () => publish(current => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, [active, key, publish, serialized]);
}
