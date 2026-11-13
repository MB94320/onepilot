"use client";
import { P6OverflowList } from "./P6OverflowList";
import { useP6SelectorLanguage } from "./p6SelectorLanguage";
import { getP6SurfaceCopy } from "@/lib/p6-ui/surfaceCopy";
import { domainLabel } from "@/lib/p6-ui/domainLabels";
export function P6Domains({domains}:{domains:readonly string[]}) {
 const language=useP6SelectorLanguage();
 const copy=getP6SurfaceCopy(language);
 return <P6OverflowList items={domains.filter(Boolean).map(key=>({id:key,label:domainLabel(key,language==='EN'?'en':'fr')}))} title={copy.authorizedModules} emptyLabel={copy.noModules}/>;
}
