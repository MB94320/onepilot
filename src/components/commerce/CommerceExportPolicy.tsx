"use client";

import type { ReactNode } from "react";
import { P6ExportPolicyProvider } from "@/components/p6/P6ExportPolicy";
import { requestCommerceExportAuthority } from "@/lib/business/commerceExportAuthority";

export function CommerceExportPolicy({ orgId, allowed, children }: { orgId: string; allowed: boolean; children: ReactNode }) {
  return (
    <P6ExportPolicyProvider value={{ allowed, authorize: () => requestCommerceExportAuthority(orgId) }}>
      {children}
    </P6ExportPolicyProvider>
  );
}
