type FinanceSection = "marges" | "facturation" | "tresorerie" | "recouvrement" | "notes-de-frais";

export function legacyFinanceDestination(orgId:string,section:FinanceSection,search:URLSearchParams) {
 const query = new URLSearchParams();
 const view = search.get("finance_view");
 if (view === "pilotage" || view === "analyses" || view === "alerts") query.set("finance_view",view);
 const layout = search.get("finance_layout");
 if (layout === "cards" || layout === "table") query.set("finance_layout",layout);
 // Keep invalid and repeated project scopes so the destination can reject them.
 // Dropping either would widen the register to the entire organization.
 for (const project of search.getAll("finance_project")) query.append("finance_project",project);
 const invoices = search.getAll("finance_invoice");
 if (section === "recouvrement" && invoices.length === 1) query.set("finance_invoice",invoices[0]);
 const suffix=query.size ? "?" + query.toString() : "";
 return "/" + encodeURIComponent(orgId) + "/finance/" + section + suffix;
}

/** A relative HTTP redirect stays on the current origin and avoids mounting the legacy layout. */
export function legacyFinanceRedirect(section:FinanceSection) {
 return async (request:Request,{params}:{params:Promise<{orgId:string}>}) => {
  const {orgId} = await params;
  const destination = legacyFinanceDestination(orgId,section,new URL(request.url).searchParams);
  return new Response(null,{status:307,headers:{Location:destination,"Cache-Control":"private, no-store"}});
 };
}
