"use client";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, CircleHelp, ClipboardList, Compass, Lightbulb, ListChecks, Target } from "lucide-react";
import { goldenSecondaryButtonClassName } from "@/components/golden/GoldenPage";
import { useOptionalP6Tenant } from "@/components/p6/P6TenantContext";
import { getShellCopy, getShellRouteLabel } from "@/lib/p6-ui/shellCopy";
import {P6Accordion,P6HeaderHelp} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {p6Typography} from "@/lib/p6-ui/typography";
export type PageHelpLink = Readonly<{ label: string; href: string }>;

export type PageHelpContent = Readonly<{
  objective: string;
  audience: readonly string[];
  whenToUse: readonly string[];
  requiredInputs?: readonly string[];
  whyItMatters: string;
  howToRead: readonly string[];
  howToFill?: readonly string[];
  howToAnalyze?: readonly string[];
  recommendedActions: readonly string[];
  expectedDecision?: readonly string[];
  expectedAction?: readonly string[];
  otherModuleImpact?: readonly string[];
  bestPractices?: readonly string[];
  futureImageSupport?: readonly string[];
  crossModuleLinks?: readonly PageHelpLink[];
  commonMistakes: readonly string[];
  practicalExample: string;
  glossary?: Readonly<Record<string, string>>;
  workflow?: readonly Readonly<{ title: string; description: string }>[];
  analysisTopics?: readonly Readonly<{ title: string; description: string }>[];
  objectives?: readonly string[];
}>;

type PageHelpProps = Readonly<{
  title: string;
  content: PageHelpContent;
  defaultOpen?: boolean;
}>;


function ListSection({title,items}:{title:string;items:readonly string[]}){
 if(!items.length)return null;
 return <section><h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">{title}</h3><ul className="mt-1 list-disc space-y-1 pl-4">{items.map(item=><li key={item}>{item}</li>)}</ul></section>;
}
const helpCopy = {
 FR: {
  contentsLabel: "Sommaire de l’aide",
  contents: "Sommaire",
  gettingStarted: "Objectif et prérequis",
  workflow: "Workflow métier",
  audience: "Pour qui",
  whenToUse: "Quand l’utiliser",
  inputs: "Données nécessaires",
  readingEditing: "Comprendre la page, actions et formulaires",
  reading: "Lecture",
  editing: "Saisie",
  analysisDecisions: "KPI, tableaux et graphiques",
  analysis: "Analyse",
  decision: "Décision attendue",
  action: "Action attendue",
  linksChecks: "Navigation, erreurs et bonnes pratiques",
  moduleLinks: "Liens entre modules",
  mistakes: "Erreurs fréquentes",
  bestPractices: "Bonnes pratiques",
  sources: "Sources et liens métier",
  exampleGlossary: "Exemple et glossaire",
 },
 EN: {
  contentsLabel: "Help contents",
  contents: "Contents",
  gettingStarted: "Purpose and prerequisites",
  workflow: "Business workflow",
  audience: "Who it is for",
  whenToUse: "When to use it",
  inputs: "Required data",
  readingEditing: "Page overview, actions and forms",
  reading: "Reading",
  editing: "Editing",
  analysisDecisions: "KPIs, tables and charts",
  analysis: "Analysis",
  decision: "Expected decision",
  action: "Expected action",
  linksChecks: "Navigation, common mistakes and best practices",
  moduleLinks: "Links between modules",
  mistakes: "Common mistakes",
  bestPractices: "Best practices",
  sources: "Sources and business links",
  exampleGlossary: "Example and glossary",
 },
} as const;

const helpRoutes = {
 "/avant-vente": "commerce",
 "/projects": "projects",
 "/finance": "finance",
 "/qualite": "quality",
} as const;

function TenantHelpLinks({links, label}: {links: readonly PageHelpLink[]; label: string}) {
 const tenant = useOptionalP6Tenant();
 const language = useP6SelectorLanguage() === "EN" ? "EN" : "FR";
 const copy = getShellCopy(language);
 const allowed = links.flatMap(link => {
  if (!tenant?.active || tenant.loading || tenant.error || tenant.switching) return [];
  const { id, slug } = tenant.active;
  const prefix = [id, slug].some(reference => reference && link.href.startsWith("/" + encodeURIComponent(reference) + "/"));
  if (!prefix) return [];
  const route = link.href.slice(link.href.indexOf("/", 1));
  const moduleKey = helpRoutes[route as keyof typeof helpRoutes];
  return moduleKey && tenant.allowedModules.includes(moduleKey) ? [{ ...link, label: getShellRouteLabel(copy, route, link.label) }] : [];
 });
 if (!allowed.length) return null;
 return <nav aria-label={label} className="grid min-w-0 gap-2 sm:grid-cols-2">
  {allowed.map(link => <Link key={link.href} href={link.href}
    className={goldenSecondaryButtonClassName + " h-auto min-h-9 w-full justify-between py-2 text-start"}>
   <span className="min-w-0 [overflow-wrap:anywhere]">{link.label}</span><ArrowUpRight aria-hidden className="size-4 shrink-0"/>
  </Link>)}
 </nav>;
}

function HelpTopics({items, ordered=false}: {items: NonNullable<PageHelpContent["workflow"]>; ordered?: boolean}) {
 const Tag = ordered ? "ol" : "ul";
 return <Tag className="grid gap-2">{items.map((item,index) =>
  <li key={item.title} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
   <p className="font-semibold">{ordered && (index + 1) + ". "}{item.title}</p>
   <p className="mt-1">{item.description}</p>
  </li>
 )}</Tag>;
}

/** Shared chapter layout for structured help and tutorials. */
function PageHelpBody({content}: {content:PageHelpContent}) {
 const labels = helpCopy[useP6SelectorLanguage()==="EN"?"EN":"FR"];
 const id = useId();
 const chapters: {key:string; title:string; icon:typeof BookOpen; body:ReactNode}[] = [
  {key:"purpose",title:labels.gettingStarted,icon:Target,body:<>
   <p className="font-semibold">{content.objective}</p>{content.whyItMatters && <p>{content.whyItMatters}</p>}
   <ListSection title={labels.gettingStarted} items={content.objectives??[]}/>
   <ListSection title={labels.audience} items={content.audience}/>
   <ListSection title={labels.whenToUse} items={content.whenToUse}/>
   <ListSection title={labels.inputs} items={content.requiredInputs??[]}/>
  </>},
 ];
 if (content.howToRead.length || content.howToFill?.length || content.recommendedActions.length) {
  chapters.push({key:"actions",title:labels.readingEditing,icon:ClipboardList,body:<>
   <ListSection title={labels.reading} items={content.howToRead}/>
   <ListSection title={labels.editing} items={content.howToFill??[]}/>
   <ListSection title={labels.action} items={content.recommendedActions}/>
  </>});
 }
 if (content.howToAnalyze?.length || content.analysisTopics?.length || content.expectedDecision?.length || content.expectedAction?.length) {
  chapters.push({key:"analysis",title:labels.analysisDecisions,icon:Compass,body:<>
   <ListSection title={labels.analysis} items={content.howToAnalyze??[]}/>
   <ListSection title={labels.decision} items={content.expectedDecision??[]}/>
   <ListSection title={labels.action} items={content.expectedAction??[]}/>
   {content.analysisTopics?.length ? <HelpTopics items={content.analysisTopics}/> : null}
  </>});
 }
 if (content.workflow?.length) chapters.push({key:"workflow",title:labels.workflow,icon:ListChecks,body:<HelpTopics items={content.workflow} ordered/>});
 if (content.otherModuleImpact?.length || content.commonMistakes.length || content.bestPractices?.length || content.crossModuleLinks?.length) {
  chapters.push({key:"links",title:labels.linksChecks,icon:ArrowUpRight,body:<>
   <ListSection title={labels.moduleLinks} items={content.otherModuleImpact??[]}/>
   <ListSection title={labels.mistakes} items={content.commonMistakes}/>
   <ListSection title={labels.bestPractices} items={content.bestPractices??[]}/>
   {content.crossModuleLinks?.length ? <TenantHelpLinks label={labels.sources} links={content.crossModuleLinks}/> : null}
  </>});
 }
 if (content.practicalExample || Object.keys(content.glossary??{}).length) {
  chapters.push({key:"example",title:labels.exampleGlossary,icon:Lightbulb,body:<>
   {content.practicalExample && <p>{content.practicalExample}</p>}
   {content.glossary && <dl className="grid gap-2 sm:grid-cols-2">{Object.entries(content.glossary).map(([term,definition])=>
    <div key={term}><dt className={p6Typography.label}>{term}</dt><dd className="mt-1">{definition}</dd></div>
   )}</dl>}
  </>});
 }
 return <div data-p6-help-body className="min-w-0 space-y-3 whitespace-pre-line [overflow-wrap:anywhere]">
  <nav aria-label={labels.contentsLabel} className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-800 dark:bg-indigo-950/40">
   <h3 className="mb-2 flex items-center gap-2 font-semibold"><CircleHelp aria-hidden className="size-4 shrink-0"/>{labels.contents}</h3>
   <ul className="grid gap-1 sm:grid-cols-2">{chapters.map(({key,title,icon:Icon}) =>
    <li key={key} className="min-w-0"><a href={"#" + id + "-" + key}
     className={goldenSecondaryButtonClassName + " h-auto min-h-9 w-full justify-start whitespace-normal py-2 text-start"}
     onClick={event=>{
      const details = document.getElementById(id + "-" + key) as HTMLDetailsElement | null;
      if (!details) return;
      event.preventDefault();
      details.open = true;
      details.querySelector("summary")?.focus({preventScroll:true});
      details.scrollIntoView({block:"nearest"});
     }}><Icon aria-hidden className="size-4 shrink-0"/>{title}</a></li>
   )}</ul>
  </nav>
  {chapters.map(({key,title,icon:Icon,body}) => <P6Accordion key={key} id={id+"-"+key} title={title} icon={Icon}>
   <div className="min-w-0 space-y-3 text-slate-700 dark:text-slate-200">{body}</div>
  </P6Accordion>)}
 </div>;
}

export default function PageHelp({title,content,defaultOpen}:PageHelpProps) {
 return <P6HeaderHelp title={title} defaultOpen={defaultOpen}><PageHelpBody content={content}/></P6HeaderHelp>;
}
