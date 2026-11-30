"use client";

import Link from "next/link";
import {useEffect,useId,useRef,useState,type FormEvent} from "react";
import {Plus,Send} from "lucide-react";
import {goldenSecondaryButtonClassName,goldenPanelClassName} from "@/components/golden/GoldenPage";
import {P6Button} from "@/components/p6/P6Primitives";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {assistantProjectId,type AssistantProjectFacts} from "@/lib/business/assistantProjectFacts";
import {pulseChatProjectReference,pulseChatSources,type PulseChatTopic} from "@/lib/business/pulseChatContext";
import {assistantSourceLabelsEn} from "@/lib/business/assistantTopics";
import {formatP6Number} from "@/lib/p6-ui/formatters";
import {P6PulseIcon} from "@/components/branding/P6PulseIcon";
import {usePulseConversation,type PulseChatProvider,type PulseChatReply,type PulseChatTurn} from "./P6PulseConversationSession";

const providerNames = {openai:"OpenAI",anthropic:"Anthropic",google:"Google"} satisfies Record<PulseChatProvider,string>;
const providerErrors:Partial<Record<string,NonNullable<PulseChatTurn["providerFailure"]>>>={
  PULSE_PROVIDER_NOT_CONFIGURED:"configuration",
  PULSE_BUDGET_APPROVAL_REQUIRED:"budget",
  PULSE_QUOTA_EXHAUSTED:"quota",
  PULSE_RATE_LIMIT:"rate",
};

const maxQuestion = 2000;

const routingCopy = {
  FR: {
    internal:"Sources internes", mode:"Mode de réponse", sendVia:"Envoyer via", switchContext:"Changer le contexte",
    noContext:"Sans contexte de page", waiting:"Réponse du fournisseur en cours…",
    warning:"Le fournisseur choisi reçoit votre message, la question précédente si elle concerne le même projet et un extrait projet autorisé. L’appel peut être facturé sur le compte connecté.",
    citations:"Éléments cités", recommendations:"Recommandations", proposedActions:"Actions proposées",
    errors:{
      configuration:"Ce fournisseur n’est pas disponible pour votre organisation.",
      budget:"Les appels à ce fournisseur ne sont pas autorisés actuellement.",
      quota:"Le plafond de consommation de ce fournisseur est atteint.",
      rate:"Trop de demandes simultanées. Réessayez dans un instant.",
      unavailable:"La réponse du fournisseur est indisponible. Vous pouvez utiliser les sources internes.",
      project:"Pour ce mode, indiquez la référence d’un projet accessible.",
    },
  },
  EN: {
    internal:"Internal sources", mode:"Response mode", sendVia:"Send via", switchContext:"Change context",
    noContext:"No page context", waiting:"Waiting for the provider’s reply…",
    warning:"The selected provider receives your message, the previous question if it concerns the same project, and an authorized project excerpt. The connected account may be charged.",
    citations:"Cited evidence", recommendations:"Recommendations", proposedActions:"Proposed actions",
    errors:{
      configuration:"This provider is unavailable for your organization.",
      budget:"Calls to this provider are currently disabled.",
      quota:"This provider’s spending limit has been reached.",
      rate:"Too many requests are running. Try again in a moment.",
      unavailable:"The provider’s reply is unavailable. Internal sources remain available.",
      project:"Enter a reference for an accessible project to use this mode.",
    },
  },
} as const;

const copy = {
  FR: {
    welcome:"Bonjour, que puis-je faire pour vous aujourd’hui ?",
    send:"Envoyer", input:"Votre message", placeholder:"Par exemple, où vérifier la marge ?",
    reset:"Nouvelle conversation", lookup:"Lecture des sources métier…", you:"Vous",
    offline:"Ce mode consulte les sources internes. Une réponse générée requiert un fournisseur disponible et autorisé.",
    sources:"Sources métier autorisées", guide:"Je peux vous orienter vers un dossier Projet ou des sources de marge, de risques, d’absences et de documents. Précisez votre recherche.",
    missing:"Ce projet ne figure pas parmi les dossiers accessibles.", denied:"La lecture de ce projet n’est pas autorisée.",
    unavailable:"Les sources de ce projet sont temporairement indisponibles.",
    project:"Dossier Projet", dates:"Dates du projet", tasks:"Tâches", risks:"Risques", actions:"Actions",
    context:"Contexte de la page", emptyFacts:"Données détaillées indisponibles sur cette source.",
    history:"Historique de cette session",
  },
  EN: {
    welcome:"Hello, what can I do for you today?",
    send:"Send", input:"Your message", placeholder:"For example, where can I check margin?",
    reset:"New conversation", lookup:"Reading business sources…", you:"You",
    offline:"This mode reads internal sources. A generated answer requires an available, authorized provider.",
    sources:"Authorized business sources", guide:"I can help you find a project record or sources for margin, risks, leave, and documents. Tell me what you would like to find.",
    missing:"This project is not among the accessible records.", denied:"You do not have access to this project.",
    unavailable:"These project sources are temporarily unavailable.",
    project:"Project record", dates:"Project dates", tasks:"Tasks", risks:"Risks", actions:"Actions",
    context:"Current page context", emptyFacts:"Detailed data is unavailable from this source.",
    history:"This session’s history",
  },
} as const;

function projectFacts(value:unknown,reference:string): AssistantProjectFacts | undefined {
  if (!value || typeof value !== "object") return;
  const facts = value as AssistantProjectFacts;
  const projectId=typeof facts.projectId==="string" && assistantProjectId(facts.projectId);
  if (!projectId || typeof facts.code!=="string" || typeof facts.name!=="string") return;
  if (projectId!==reference && facts.code.toLowerCase()!==reference.toLowerCase()) return;
  return facts;
}

function providerReply(value:unknown,facts:AssistantProjectFacts,provider:PulseChatProvider): PulseChatReply | undefined {
  if (!value || typeof value!=="object") return;
  const {source,result,model,provider:returnedProvider}=value as Record<string,unknown>;
  if (!source || typeof source!=="object" || !result || typeof result!=="object" ||
      typeof model!=="string" || returnedProvider!==provider) return;
  const identity=source as {projectId?:unknown;code?:unknown};
  if (identity.projectId!==facts.projectId || identity.code!==facts.code) return;
  const {analysis,citations,recommendations,proposedActions}=result as Record<string,unknown>;
  if (typeof analysis!=="string" || !analysis.trim()) return;
  const lines=(data:unknown):string[]=>Array.isArray(data)?data.filter((item):item is string=>typeof item==="string"&&Boolean(item.trim())):[];
  return {text:analysis,provider,model,citations:lines(citations),recommendations:lines(recommendations),proposedActions:lines(proposedActions)};
}

export function P6PulseChat({orgId,initialTopic,project,contextLabel,compact=false}:{
  orgId:string;initialTopic?:PulseChatTopic;project?:string|null;contextLabel?:string;compact?:boolean;
}) {
  const {active,allowedModules,loading,switching,error} = useP6Tenant();
  const english = useP6SelectorLanguage()==="EN";
  const labels = copy[english?"EN":"FR"];
  const {turns,add,reset} = usePulseConversation();
  const id=useId();
  const input=useRef<HTMLTextAreaElement>(null);
  const log=useRef<HTMLDivElement>(null);
  const request=useRef<AbortController | null>(null);
  const [draft,setDraft]=useState("");
  const [provider,setProvider]=useState<PulseChatProvider|null>(null);
  const [usePageContext,setUsePageContext]=useState(true);
  const [pending,setPending]=useState<{question:string;provider:boolean}|null>(null);
  const routeLabels=routingCopy[english?"EN":"FR"];
  const citationLabels={project:labels.project,dates:labels.dates,tasks:labels.tasks,risks:labels.risks,actions:labels.actions};
  const ready=active && (active.id===orgId||active.slug===orgId) && !loading && !switching && !error
    && allowedModules.includes("ai") && allowedModules.includes("documents");

  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{
    if (log.current) log.current.scrollTop=log.current.scrollHeight;
  },[turns,pending]);

  function newConversation() {
    request.current?.abort();
    request.current=null;
    setPending(null);
    setDraft("");
    setProvider(null);
    setUsePageContext(true);
    reset();
    input.current?.focus();
  }

  async function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question=draft.trim();
    if (!ready||!question||question.length>maxQuestion||request.current) return;
    const previous=turns.at(-1);
    const lastTopic=previous?.topic??(usePageContext?initialTopic:undefined);
    const source=pulseChatSources(question,orgId,allowedModules,lastTopic);
    const turn:PulseChatTurn={question,topic:source?.topic,links:source?.links??[]};
    const reference=allowedModules.includes("projects")
      ? pulseChatProjectReference(question)??(provider||source?.topic.domain==="project"
        ? (usePageContext?project:null)??previous?.facts?.projectId
        : null)
      : null;
    setDraft("");
    if (!reference) {
      if (provider) turn.providerFailure="project";
      add(turn);
      input.current?.focus();
      return;
    }

    const controller=new AbortController();
    request.current=controller;
    setPending({question,provider:Boolean(provider)});
    try {
      const endpoint="/api/organizations/"+encodeURIComponent(orgId)+"/documents/assistant-project";
      const read=await fetch(endpoint+"?reference="+encodeURIComponent(reference),{
        signal:controller.signal,cache:"no-store",credentials:"same-origin",
      });
      if (read.ok) {
        turn.facts=projectFacts((await read.json()).facts,reference);
        if (!turn.facts) turn.projectRead="unavailable";
      } else turn.projectRead=read.status===401||read.status===403?"denied":read.status===404?"missing":"unavailable";
      if (provider && turn.facts) {
        const facts=turn.facts;
        const previousQuestion=previous?.facts?.projectId===facts.projectId && previous.reply?.provider===provider ? previous.question : "";
        const combined=previousQuestion && (english
          ? "Previous question: "+previousQuestion+"\nFollow-up: "+question
          : "Question précédente : "+previousQuestion+"\nSuite : "+question);
        const followUp=combined && combined.length<=maxQuestion ? combined : question;
        const result=await fetch(endpoint,{
          method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,
          credentials:"same-origin",cache:"no-store",
          body:JSON.stringify({projectId:facts.projectId,expectedCode:facts.code,question:followUp,language:english?"EN":"FR",provider,consent:true}),
        });
        const payload=await result.json();
        if (result.ok) turn.reply=providerReply(payload,facts,provider);
        if (!turn.reply) {
          const error=typeof payload?.error==="string"?payload.error:"";
          turn.providerFailure=Object.hasOwn(providerErrors,error)?providerErrors[error]:"unavailable";
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        if (provider && turn.facts) turn.providerFailure="unavailable";
        else turn.projectRead="unavailable";
      }
    } finally {
      if (!controller.signal.aborted) {
        add(turn);
        setPending(null);
        request.current=null;
        input.current?.focus();
      }
    }
  }

  if (!ready) return null;

  return <section className={(compact?"":goldenPanelClassName)+" min-w-0 space-y-3 p-3 sm:p-4"} aria-labelledby={id}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="flex items-center gap-2 text-sm font-semibold">
        <P6PulseIcon aria-hidden className="size-5 text-indigo-700 dark:text-indigo-300"/> P6ONE Pulse
      </h2>
      <P6Button onClick={newConversation}><Plus aria-hidden className="size-4"/>{labels.reset}</P6Button>
    </div>
    {(contextLabel||!compact)&&<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
      {contextLabel&&<>
        <span>{usePageContext?labels.context+" · "+contextLabel:routeLabels.noContext}</span>
        <button type="button" className="rounded px-1 text-indigo-700 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300 dark:hover:bg-indigo-950"
          disabled={Boolean(pending)} onClick={()=>setUsePageContext(value=>!value)}>{routeLabels.switchContext}</button>
      </>}
      {!compact&&<Link className={goldenSecondaryButtonClassName} prefetch={false}
        href={"/"+encodeURIComponent(orgId)+"/p6one-ai?ai_area=providers"}>
        {english?"AI providers":"Fournisseurs IA"}
      </Link>}
    </div>}
    {!provider&&<p className="text-xs text-slate-600 dark:text-slate-300">{labels.offline}</p>}
    <div ref={log} role="log" aria-live="polite" aria-label={labels.history}
      className={"min-w-0 space-y-3 overflow-y-auto rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-950/60 "+(compact?"[max-height:min(32dvh,16rem)]":"[max-height:min(40dvh,24rem)]")}>
      <p className="text-slate-800 dark:text-slate-100">{labels.welcome}</p>
      {turns.map((turn,index)=><article key={index} className="space-y-2">
        <p className="ml-auto w-fit max-w-[92%] whitespace-pre-wrap break-words rounded-xl bg-indigo-100 px-3 py-2 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-100">
          <span className="sr-only">{labels.you}: </span>{turn.question}
        </p>
        <div className="space-y-2 rounded-xl bg-white p-3 text-slate-800 dark:bg-slate-900 dark:text-slate-100">
          {turn.providerFailure&&<p role="status">{routeLabels.errors[turn.providerFailure]}</p>}
          {turn.projectRead&&<p>{labels[turn.projectRead]}</p>}
          {turn.reply&&<>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{providerNames[turn.reply.provider]} · {turn.reply.model}</p>
            <p className="whitespace-pre-wrap break-words">{turn.reply.text}</p>
            {[{title:routeLabels.citations,items:turn.reply.citations.flatMap(key=>Object.hasOwn(citationLabels,key)?[citationLabels[key as keyof typeof citationLabels]]:[])},{title:routeLabels.recommendations,items:turn.reply.recommendations},
              {title:routeLabels.proposedActions,items:turn.reply.proposedActions}].map(({title,items})=>items.length>0&&
              <div key={title}><p className="text-xs font-semibold">{title}</p>
                <ul className="list-disc space-y-1 pl-5 text-xs">{items.map((item,index)=><li key={index}>{item}</li>)}</ul>
              </div>)}
          </>}
          {turn.facts&&<div>
            <Link className={goldenSecondaryButtonClassName+" max-w-full break-words"} prefetch={false} href={"/"+encodeURIComponent(orgId)+"/projects/"+encodeURIComponent(turn.facts.projectId)}>
              {turn.facts.code} · {turn.facts.name}
            </Link>
            {turn.facts.coverage==="directory"?<p className="mt-1 text-xs">{labels.emptyFacts}</p>:
              <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {(["tasks","risks","actions"] as const).map(metric=>typeof turn.facts?.[metric]==="number"&&<div key={metric} className="flex gap-1">
                  <dt>{labels[metric]}</dt><dd>{formatP6Number(turn.facts[metric],{locale:english?"en":"fr"})}</dd>
                </div>)}
              </dl>}
          </div>}
          {turn.links.length>0&&<div className="space-y-1">
            <p className="text-xs font-semibold">{labels.sources}</p>
            <ul className="flex flex-wrap gap-1.5">{turn.links.map(link=><li key={link.href}>
              <Link className={goldenSecondaryButtonClassName} href={link.href} prefetch={false}>{english?assistantSourceLabelsEn[link.label]??link.label:link.label}</Link>
            </li>)}</ul>
          </div>}
          {!turn.reply&&!turn.providerFailure&&!turn.projectRead&&!turn.facts&&!turn.links.length&&<p>{labels.guide}</p>}
        </div>
      </article>)}
      {pending&&<div className="space-y-1">
        <p className="ml-auto w-fit max-w-[92%] whitespace-pre-wrap break-words rounded-xl bg-indigo-100 px-3 py-2 dark:bg-indigo-950">{pending.question}</p>
        <p role="status">{pending.provider?routeLabels.waiting:labels.lookup}</p>
      </div>}
    </div>
    {allowedModules.includes("projects")&&<details className="text-xs text-slate-600 dark:text-slate-300">
      <summary className="w-fit cursor-pointer rounded py-1 font-medium focus-visible:outline-2 focus-visible:outline-indigo-500">
        {routeLabels.mode} · {provider?providerNames[provider]:routeLabels.internal}
      </summary>
      <label className="flex flex-wrap items-center gap-2 py-1">
        <span className="sr-only">{routeLabels.mode}</span>
        <select value={provider??""} disabled={Boolean(pending)}
          className="max-w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-600 dark:bg-slate-900"
          onChange={event=>{
            const value=event.target.value;
            setProvider(Object.hasOwn(providerNames,value)?value as PulseChatProvider:null);
          }}>
          <option value="">{routeLabels.internal}</option>
          {Object.entries(providerNames).map(([value,label])=><option key={value} value={value}>{label} · BYOK</option>)}
        </select>
      </label>
    </details>}
    {provider&&<p className="text-xs text-slate-600 dark:text-slate-300">{routeLabels.warning}</p>}
    <form onSubmit={event=>void send(event)} className="flex min-w-0 flex-wrap items-end gap-2">
      <label className="min-w-[12ch] flex-1">
        <span className="sr-only">{labels.input}</span>
        <textarea ref={input} autoFocus={compact} rows={2} maxLength={maxQuestion} value={draft} onChange={event=>setDraft(event.target.value)}
          onKeyDown={event=>{
            if (event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={labels.placeholder} className="block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-900"/>
      </label>
      <P6Button type="submit" variant="primary" disabled={!draft.trim()||Boolean(pending)} className="min-h-10">
        <Send aria-hidden className="size-4"/>{provider?routeLabels.sendVia+" "+providerNames[provider]:labels.send}
      </P6Button>
    </form>
  </section>;
}
