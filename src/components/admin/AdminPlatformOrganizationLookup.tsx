"use client";

import Link from "next/link";
import { P6Button, P6CoverageNotice } from "@/components/p6/P6Primitives";
import { goldenInputClassName,goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { platformOrganizationLookupFields,type PlatformOrganizationLookup } from "@/lib/admin/platformOrganizationLookup";

const copy={
 FR:{
  title:"Rechercher dans toutes les entreprises autorisées",field:"Rechercher par",query:"Terme recherché",
  create:"Créer une entreprise de recette",name:"Nom",slug:"Identifiant d’URL",reference:"Référence exacte",find:"Rechercher",clear:"Effacer la recherche",
  invalid:"Vérifiez le critère de recherche. Pour une référence, saisissez son UUID complet.",
  results:(count:number)=>`${count.toLocaleString("fr-FR")} ${count===1?"résultat":"résultats"} dans le registre`,
 },
 EN:{
  title:"Search across all authorized organizations",field:"Search by",query:"Search term",
  create:"Create test organization",name:"Name",slug:"URL identifier",reference:"Exact reference",find:"Search",clear:"Clear search",
  invalid:"Check the search criterion. For a reference, enter its complete UUID.",
  results:(count:number)=>`${count.toLocaleString("en")} ${count===1?"result":"results"} in the register`,
 },
} as const;

export function AdminPlatformOrganizationLookup({lookup,total,language}:{
 lookup:PlatformOrganizationLookup;total:number|null;language:keyof typeof copy;
}){
 const labels=copy[language];
 const applied=lookup.state==="search";
 const draft=applied?lookup:lookup.state==="invalid"?lookup.correction:undefined;
 return <section aria-label={labels.title} className="space-y-2">
  <form action="/platform/admin/organizations" method="get" className="flex flex-wrap items-end gap-2"
   key={draft?`${lookup.state}:${draft.field}:${draft.value}`:lookup.state}>
   <label className="grid gap-1 text-xs">{labels.field}
    <select name="org_field" defaultValue={draft?.field??"name"} className={goldenInputClassName}>
     {platformOrganizationLookupFields.map(field=><option key={field} value={field}>{labels[field]}</option>)}
    </select>
   </label>
   <label className="grid min-w-0 flex-1 gap-1 text-xs sm:max-w-80">{labels.query}
    <input name="org_query" type="search" defaultValue={draft?.value??""} maxLength={120} className={goldenInputClassName} required/>
   </label>
   <P6Button type="submit">{labels.find}</P6Button>
   {lookup.state!=="none"&&<Link className={goldenSecondaryButtonClassName} href="/platform/admin/organizations">{labels.clear}</Link>}
  </form>
  <Link href="/platform/admin/organizations/create" className={goldenSecondaryButtonClassName}>{labels.create}</Link>
  {lookup.state==="invalid"&&<P6CoverageNotice title={labels.title} tone="warning">{labels.invalid}</P6CoverageNotice>}
  {applied&&total!==null&&<p role="status" className="text-sm">{labels.results(total)}</p>}
 </section>;
}
