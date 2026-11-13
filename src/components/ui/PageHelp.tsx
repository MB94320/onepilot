"use client";
import Link from "next/link";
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
}>;

type PageHelpProps = Readonly<{
  title: string;
  content: PageHelpContent;
}>;


function ListSection({title,items}:{title:string;items:readonly string[]}){
 if(!items.length)return null;
 return <section><h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">{title}</h3><ul className="mt-1 list-disc space-y-1 pl-4">{items.map(item=><li key={item}>{item}</li>)}</ul></section>;
}
const helpCopy = {
 FR: {
  contentsLabel: "Sommaire de l’aide",
  contents: "Sommaire",
  gettingStarted: "Prise en main",
  audience: "Pour qui",
  whenToUse: "Quand l’utiliser",
  inputs: "Données nécessaires",
  readingEditing: "Lecture et saisie",
  reading: "Lecture",
  editing: "Saisie",
  analysisDecisions: "Analyse et décisions",
  analysis: "Analyse",
  decision: "Décision attendue",
  action: "Action attendue",
  linksChecks: "Liens métier et points de vigilance",
  moduleLinks: "Liens entre modules",
  mistakes: "Erreurs fréquentes",
  bestPractices: "Bonnes pratiques",
  sources: "Sources et liens métier",
  exampleGlossary: "Exemple et glossaire",
  example: "Exemple",
 },
 EN: {
  contentsLabel: "Help contents",
  contents: "Contents",
  gettingStarted: "Getting started",
  audience: "Who it is for",
  whenToUse: "When to use it",
  inputs: "Required data",
  readingEditing: "Reading and editing",
  reading: "Reading",
  editing: "Editing",
  analysisDecisions: "Analysis and decisions",
  analysis: "Analysis",
  decision: "Expected decision",
  action: "Expected action",
  linksChecks: "Business links and checks",
  moduleLinks: "Links between modules",
  mistakes: "Common mistakes",
  bestPractices: "Best practices",
  sources: "Sources and business links",
  exampleGlossary: "Example and glossary",
  example: "Example",
 },
} as const;

/** Full contextual help displayed from the canonical header action. */
export default function PageHelp({title,content}:PageHelpProps){
 const labels=helpCopy[useP6SelectorLanguage()==='EN'?'EN':'FR'];
 const hasInputs=Boolean(content.requiredInputs?.length);
 const hasAnalysis=Boolean(content.howToAnalyze?.length||content.expectedDecision?.length);
 const actions=content.expectedAction??content.recommendedActions;
 const hasReferences=Boolean(content.otherModuleImpact?.length||content.crossModuleLinks?.length);
 const hasWarnings=Boolean(content.commonMistakes.length||content.bestPractices?.length);
 return <P6HeaderHelp title={title}>
  <p>{content.objective}</p>
  <p>{content.whyItMatters}</p>
  <section aria-label={labels.contentsLabel} className="space-y-2">
   <h2 className={p6Typography.sectionTitle}>{labels.contents}</h2>
   <P6Accordion title={labels.gettingStarted}>
    <div className="space-y-3">
     <ListSection title={labels.audience} items={content.audience}/>
     <ListSection title={labels.whenToUse} items={content.whenToUse}/>
     {hasInputs&&<ListSection title={labels.inputs} items={content.requiredInputs??[]}/>}
    </div>
   </P6Accordion>
   <P6Accordion title={labels.readingEditing}>
    <div className="space-y-3">
     <ListSection title={labels.reading} items={content.howToRead}/>
     <ListSection title={labels.editing} items={content.howToFill??[]}/>
    </div>
   </P6Accordion>
   {(hasAnalysis||actions.length>0)&&<P6Accordion title={labels.analysisDecisions}>
    <div className="space-y-3">
     <ListSection title={labels.analysis} items={content.howToAnalyze??[]}/>
     <ListSection title={labels.decision} items={content.expectedDecision??[]}/>
     <ListSection title={labels.action} items={actions}/>
    </div>
   </P6Accordion>}
   {(hasReferences||hasWarnings)&&<P6Accordion title={labels.linksChecks}>
    <div className="space-y-3">
     <ListSection title={labels.moduleLinks} items={content.otherModuleImpact??[]}/>
     <ListSection title={labels.mistakes} items={content.commonMistakes}/>
     <ListSection title={labels.bestPractices} items={content.bestPractices??[]}/>
     {content.crossModuleLinks?.length?<nav aria-label={labels.sources} className="flex flex-wrap gap-x-4 gap-y-1">
      {content.crossModuleLinks.map(link=><Link key={link.href} href={link.href} className="text-indigo-700 underline underline-offset-2 dark:text-indigo-300">{link.label}</Link>)}
     </nav>:null}
    </div>
   </P6Accordion>}
   <P6Accordion title={content.glossary&&Object.keys(content.glossary).length?labels.exampleGlossary:labels.example}>
    <div className="space-y-3">
     <p>{content.practicalExample}</p>
     {content.glossary&&Object.keys(content.glossary).length?<dl className="grid gap-2 sm:grid-cols-2">
      {Object.entries(content.glossary).map(([term,definition])=><div key={term}><dt className={p6Typography.label}>{term}</dt><dd className="mt-1">{definition}</dd></div>)}
     </dl>:null}
    </div>
   </P6Accordion>
  </section>
 </P6HeaderHelp>;
}
