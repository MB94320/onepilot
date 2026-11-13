"use client";
import type { ReactNode } from "react";
import { useP6Tenant } from "./P6TenantContext";

/** Every context entry uses the same cache-purge contract as the switcher. */
export function P6TenantLink({ tenantId, children, className }: { tenantId: string; children: ReactNode; className?: string }) {
  const context = useP6Tenant();
  return <button type="button" className={className} disabled={context.loading || context.switching || context.error} onClick={() => void context.switchTo(tenantId)}>{children}</button>;
}
