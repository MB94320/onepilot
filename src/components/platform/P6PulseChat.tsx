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
import {usePulseConversation,type PulseChatTurn} from "./P6PulseConversationSession";

const maxQuestion = 2000;

const copy = {
  FR: {
    welcome:"Bonjour, que puis-je faire pour vous aujourd’hui ?",
    send:"Envoyer", input:"Votre message", placeholder:"Par exemple, où vérifier la marge ?",
    reset:"Nouvelle conversation", lookup:"Lecture des sources métier…", you:"Vous",
    offline:"Modèle indisponible. Pulse peut retrouver des sources métier et lire les dossiers Projet accessibles.",
    sources:"Sources métier autorisées", guide:"Je peux vous orienter vers un dossier Projet ou des sources de marge, de risques, d’absences et de documents. Précisez votre recherche.",
    missing:"Ce projet ne figure pas parmi les dossiers accessibles.", denied:"La lecture de ce projet n’est pas autorisée.",
    unavailable:"Les sources de ce projet sont temporairement indisponibles.",
    project:"Dossier Projet", tasks:"Tâches", risks:"Risques", actions:"Actions",
    context:"Contexte de la page", emptyFacts:"Données détaillées indisponibles sur cette source.",
    history:"Historique de cette session",
  },
  EN: {
    welcome:"Hello, what can I do for you today?",
    send:"Send", input:"Your message", placeholder:"For example, where can I check margin?",
    reset:"New conversation", lookup:"Reading business sources…", you:"You",
    offline:"The model is unavailable. Pulse can find business sources and read accessible project records.",
    sources:"Authorized business sources", guide:"I can help you find a project record or sources for margin, risks, leave, and documents. Tell me what you would like to find.",
    missing:"This project is not among the accessible records.", denied:"You do not have access to this project.",
    unavailable:"These project sources are temporarily unavailable.",
    project:"Project record", tasks:"Tasks", risks:"Risks", actions:"Actions",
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

export function P6PulseChat({orgId,initialTopic,project,contextLabel}:{
  orgId:string;initialTopic?:PulseChatTopic;project?:string|null;contextLabel?:string;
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
  const [pending,setPending]=useState<string|null>(null);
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
    reset();
    input.current?.focus();
  }

  async function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question=draft.trim();
    if (!ready||!question||question.length>maxQuestion||request.current) return;
    const lastTopic=turns.at(-1)?.topic??initialTopic;
    const source=pulseChatSources(question,orgId,allowedModules,lastTopic);
    const turn:PulseChatTurn={question,topic:source?.topic,links:source?.links??[]};
    const reference=allowedModules.includes("projects")
      ? pulseChatProjectReference(question)??(source?.topic.domain==="project"?project??turns.at(-1)?.facts?.projectId:null)
      : null;
    setDraft("");
    if (!reference) {
      add(turn);
      input.current?.focus();
      return;
    }

    const controller=new AbortController();
    request.current=controller;
    setPending(question);
    try {
      // Only the bounded project reference goes to the existing protected reader.
      // The freely typed question stays in the current session.
      const url="/api/organizations/"+encodeURIComponent(orgId)+"/documents/assistant-project?reference="+encodeURIComponent(reference);
      const result=await fetch(url,{signal:controller.signal,cache:"no-store",credentials:"same-origin"});
      if (result.ok) {
        turn.facts=projectFacts((await result.json()).facts,reference);
        if (!turn.facts) turn.projectRead="unavailable";
      } else turn.projectRead=result.status===401||result.status===403?"denied":result.status===404?"missing":"unavailable";
    } catch {
      if (!controller.signal.aborted) turn.projectRead="unavailable";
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

  return <section className={goldenPanelClassName+" min-w-0 space-y-4 p-3 sm:p-4"} aria-labelledby={id}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="flex items-center gap-2 text-sm font-semibold">
        <P6PulseIcon aria-hidden className="size-5 text-indigo-700 dark:text-indigo-300"/> P6ONE Pulse
      </h2>
      <P6Button onClick={newConversation}><Plus aria-hidden className="size-4"/>{labels.reset}</P6Button>
    </div>
    {contextLabel&&<p className="text-xs text-slate-600 dark:text-slate-300">{labels.context} · {contextLabel}</p>}
    <p className="text-xs text-slate-600 dark:text-slate-300">{labels.offline}{" "}
      <Link className="font-medium text-indigo-700 underline underline-offset-2 dark:text-indigo-300" prefetch={false}
        href={"/"+encodeURIComponent(orgId)+"/p6one-ai?ai_area=providers"}>
        {english?"AI providers":"Fournisseurs IA"}
      </Link>
    </p>
    <div ref={log} role="log" aria-live="polite" aria-label={labels.history}
      className="min-w-0 space-y-3 overflow-y-auto rounded-xl bg-slate-50 p-3 text-sm [max-height:min(40dvh,24rem)] dark:bg-slate-950/60">
      <p className="text-slate-800 dark:text-slate-100">{labels.welcome}</p>
      {turns.map((turn,index)=><article key={index} className="space-y-2">
        <p className="ml-auto w-fit max-w-[92%] whitespace-pre-wrap break-words rounded-xl bg-indigo-100 px-3 py-2 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-100">
          <span className="sr-only">{labels.you}: </span>{turn.question}
        </p>
        <div className="space-y-2 rounded-xl bg-white p-3 text-slate-800 dark:bg-slate-900 dark:text-slate-100">
          {turn.projectRead&&<p>{labels[turn.projectRead]}</p>}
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
          {!turn.projectRead&&!turn.facts&&!turn.links.length&&<p>{labels.guide}</p>}
        </div>
      </article>)}
      {pending&&<div className="space-y-1">
        <p className="ml-auto w-fit max-w-[92%] whitespace-pre-wrap break-words rounded-xl bg-indigo-100 px-3 py-2 dark:bg-indigo-950">{pending}</p>
        <p role="status">{labels.lookup}</p>
      </div>}
    </div>
    <form onSubmit={event=>void send(event)} className="flex min-w-0 flex-wrap items-end gap-2">
      <label className="min-w-[12ch] flex-1">
        <span className="sr-only">{labels.input}</span>
        <textarea ref={input} rows={2} maxLength={maxQuestion} value={draft} onChange={event=>setDraft(event.target.value)}
          onKeyDown={event=>{
            if (event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={labels.placeholder} className="block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-600 dark:bg-slate-900"/>
      </label>
      <P6Button type="submit" variant="primary" disabled={!draft.trim()||Boolean(pending)} className="min-h-10">
        <Send aria-hidden className="size-4"/>{labels.send}
      </P6Button>
    </form>
  </section>;
}
