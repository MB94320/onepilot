"use client";
import { P6OverflowList } from "./P6OverflowList";
import { domainLabel } from "@/lib/p6-ui/domainLabels";
export function P6Domains({domains}:{domains:readonly string[]}) {
 return <P6OverflowList items={domains.filter(Boolean).map(key=>({id:key,label:domainLabel(key)}))} title="Modules autorisés" emptyLabel="Aucun module"/>;
}
