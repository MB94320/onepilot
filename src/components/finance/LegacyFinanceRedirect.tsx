import {redirect} from "next/navigation";

type FinanceSection = "marges" | "facturation" | "tresorerie" | "recouvrement" | "notes-de-frais";
export type LegacyFinanceProps = {
 params: Promise<{orgId:string}>;
 searchParams: Promise<Record<string,string|string[]|undefined>>;
};

export default async function LegacyFinanceRedirect({params,searchParams,section}:LegacyFinanceProps & {section:FinanceSection}) {
 const [{orgId},search] = await Promise.all([params,searchParams]);
 const query = new URLSearchParams();
 const view = search.finance_view;
 if (view === "pilotage" || view === "analyses" || view === "alerts") query.set("finance_view",view);
 const layout = search.finance_layout;
 if (layout === "cards" || layout === "table") query.set("finance_layout",layout);
 const suffix=query.size ? "?" + query.toString() : "";
 return redirect("/" + encodeURIComponent(orgId) + "/finance/" + section + suffix);
}
