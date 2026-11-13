"use client";
import {P6InlineGuidance} from "@/components/p6/P6Primitives";
type CompactHelpSection=Readonly<{title:string;description:string}>;
type CompactHelpProps=Readonly<{title:string;intro:string;sections:readonly CompactHelpSection[]}>;
export default function CompactHelp({title,intro,sections}:CompactHelpProps){
 return <P6InlineGuidance title={title} summary={intro}><dl className="grid gap-3 sm:grid-cols-2">{sections.map(section=><div key={section.title}><dt className="text-xs font-semibold text-slate-700 dark:text-slate-200">{section.title}</dt><dd className="mt-1">{section.description}</dd></div>)}</dl></P6InlineGuidance>;
}
