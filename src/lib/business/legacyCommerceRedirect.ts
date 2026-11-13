const filters: Record<"clients" | "contacts" | "fournisseurs" | "prospects", Record<string, string>> = {
  clients: { role: "client" },
  contacts: { tab: "contacts" },
  fournisseurs: { role: "supplier" },
  prospects: { role: "prospect" },
};

export function legacyCommerceRedirect(alias: keyof typeof filters) {
  return async (_request: Request, { params }: { params: Promise<{ orgId: string }> }) => {
    const { orgId } = await params;
    const search = new URLSearchParams(filters[alias]);
    const location = `/${encodeURIComponent(orgId)}/commerce/tiers?${search}`;
    return new Response(null, { status: 307, headers: { Location: location, "Cache-Control": "private, no-store" } });
  };
}
