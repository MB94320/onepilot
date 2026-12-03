"use client";

import Link from "next/link";
import {useEffect,useId,useRef,useState,type FormEvent} from "react";
import {Plus,Send} from "lucide-react";
import {goldenSecondaryButtonClassName,goldenPanelClassName} from "@/components/golden/GoldenPage";
import {P6Button} from "@/components/p6/P6Primitives";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {assistantProjectId,assistantProjectReference,type AssistantProjectFacts} from "@/lib/business/assistantProjectFacts";
import {pulseOperationalTopic} from "@/lib/business/pulseOperationalTopic";
import {pulseReplyAnalysisAnchor} from "@/lib/business/pulsePromptHistory";
import {pulseChatIsFollowUp,pulseChatProjectReference,pulseChatReplaySelection,pulseChatSources,type PulseChatTopic} from "@/lib/business/pulseChatContext";
import {assistantDomains,assistantSourceLabelsEn} from "@/lib/business/assistantTopics";
import {formatP6Number} from "@/lib/p6-ui/formatters";
import {P6PulseIcon} from "@/components/branding/P6PulseIcon";
import {P6PulseHistoryControl} from "./P6PulseHistoryControl";
import {usePulseConversation,type PulseChatProvider,type PulseChatReply,type PulseChatTurn} from "./P6PulseConversationSession";

const providerNames = {openai:"OpenAI",anthropic:"Anthropic",google:"Gemini"} satisfies Record<PulseChatProvider,string>;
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
    noContext:"Sans contexte de page", selectedProject:"Projet filtré", selectedClient:"Client filtré", waiting:"Réponse du fournisseur en cours…",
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
    noContext:"No page context", selectedProject:"Selected project", selectedClient:"Selected client", waiting:"Waiting for the provider’s reply…",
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
    offline:"Sources internes. L’inférence requiert un fournisseur autorisé." ,
    sources:"Sources métier autorisées", guide:"Je peux vous orienter vers un dossier Projet ou des sources de marge, de risques, d’absences et de documents. Précisez votre recherche.",
    missing:"Ce projet ne figure pas parmi les dossiers accessibles.", denied:"La lecture de ce projet n’est pas autorisée.",
    unavailable:"Les sources de ce projet sont temporairement indisponibles.",
    project:"Dossier Projet", dates:"Dates du projet", tasks:"Tâches", risks:"Risques", actions:"Actions",
    context:"Contexte de la page", emptyFacts:"Données détaillées indisponibles sur cette source.",
    restored:"Cette question provient de votre historique.", rerun:"Préparer la question",recompute:"Recalculer la réponse",recomputed:"Réponse recalculée selon vos accès actuels.",
    refreshHistory:"Recalculer les réponses du fil", historyDenied:"Les accès actuels ne permettent plus de relire cette réponse.",
    history:"Historique de cette session", available:"Posez une question sur vos données métier.",
    advanced:"Options avancées", scope:"Périmètre", page:"Page actuelle", portfolio:"Portefeuille complet", projectScope:"Un projet", projects:"Plusieurs projets", client:"Client",
    organization:"Organisation", domain:"Domaine", autoDomain:"Détection automatique", period:"Période", references:"Références projet",
    referenceHint:"Ex. PRJ-2026-003", severalHint:"2 à 6 références séparées par des virgules", clientHint:"Identifiant du client",
    invalidScope:"Vérifiez le projet, le client ou la période indiqués.", insufficient:"Je n’ai pas assez de données vérifiables dans ce périmètre pour répondre.",
    followUp:"Et pour ce mois-ci ?", directoryLoading:"Chargement des choix autorisés…",
    directoryUnavailable:"Liste indisponible. Vous pouvez saisir une référence autorisée.", directoryLimited:"Premiers résultats accessibles. Saisissez la référence pour un autre projet.",
    chooseProject:"Ajouter un projet", chooseClient:"Choisir un client",
    guidance:"Les sources citées peuvent vous aider à vérifier ce point. Les données disponibles ne permettent pas de répondre directement.",
    projectSummary:"Voici les faits disponibles sur le projet demandé.", analysisUnavailable:"La lecture métier est indisponible. Vous pouvez ouvrir les sources autorisées.",
  },
  EN: {
    welcome:"Hello, what can I do for you today?",
    send:"Send", input:"Your message", placeholder:"For example, where can I check margin?",
    reset:"New conversation", lookup:"Reading business sources…", you:"You",
    offline:"Internal sources. Inference requires an authorized provider.",
    sources:"Authorized business sources", guide:"I can help you find a project record or sources for margin, risks, leave, and documents. Tell me what you would like to find.",
    missing:"This project is not among the accessible records.", denied:"You do not have access to this project.",
    unavailable:"These project sources are temporarily unavailable.",
    project:"Project record", dates:"Project dates", tasks:"Tasks", risks:"Risks", actions:"Actions",
    context:"Current page context", emptyFacts:"Detailed data is unavailable from this source.",
    restored:"This question comes from your history.", rerun:"Prepare question",recompute:"Refresh answer",recomputed:"Answer refreshed using your current access.",
    refreshHistory:"Refresh this conversation’s answers", historyDenied:"Your current access no longer permits reading this answer.",
    history:"This session’s history", available:"Ask a question about your business data.",
    advanced:"Advanced options", scope:"Scope", page:"Current page", portfolio:"Entire portfolio", projectScope:"One project", projects:"Multiple projects", client:"Client",
    organization:"Organization", domain:"Domain", autoDomain:"Automatic detection", period:"Period", references:"Project references",
    referenceHint:"E.g. PRJ-2026-003", severalHint:"2 to 6 references separated by commas", clientHint:"Client ID",
    invalidScope:"Check the project, client or period you entered.", insufficient:"There is not enough verifiable data in this scope to answer.",
    followUp:"And for this month?", directoryLoading:"Loading available choices…",
    directoryUnavailable:"The list is unavailable. You can enter an authorized reference.", directoryLimited:"First available results. Enter the reference for another project.",
    chooseProject:"Add a project", chooseClient:"Choose a client",
    guidance:"The cited sources can help you check this. The available data does not support a direct answer.",
    projectSummary:"Here are the available facts for the requested project.", analysisUnavailable:"Business data is unavailable. You can open the authorized sources.",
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

type AnalysisScope = "page" | "portfolio" | "project" | "projects" | "client";
type DirectoryProject = {id:string; code:string; name:string; client_id:string|null; client_name:string|null};
type ContextDirectory = {scope:string; projects:DirectoryProject[]; limited:boolean; failed:boolean};
const directoryLimit = 150;

const domainsEn:Record<string,string>={commerce:"Sales",project:"Projects",hr:"Human Resources",skills:"Skills",quality:"Quality",finance:"Finance",ged:"Documents",pilotage:"Management",admin:"Administration"};

function parseInternalAnswer(value:unknown,orgId:string) {
  if (!value||typeof value!=="object") return;
  const {status,answer,links}=value as Record<string,unknown>;
  if ((status!=="answered"&&status!=="insufficient"&&status!=="unsupported")||typeof answer!=="string"||!answer.trim()) return;
  const tenantPrefix="/"+encodeURIComponent(orgId)+"/";
  const safeLinks=Array.isArray(links)?links.slice(0,8).flatMap(link=>{
    if (!link||typeof link.label!=="string"||typeof link.href!=="string"||!link.href.startsWith(tenantPrefix)) return [];
    const url=new URL(link.href,"https://pulse.invalid");
    return url.origin==="https://pulse.invalid"&&url.pathname.startsWith(tenantPrefix)?[{label:link.label,href:link.href}]:[];
  }):[];
  return {status,answer:answer.trim(),links:safeLinks};
}

export function P6PulseChat({orgId,initialTopic,project,client,period,contextLabel,compact=false}:{
  orgId:string;initialTopic?:PulseChatTopic;project?:string|null;client?:string|null;period?:string|null;contextLabel?:string;compact?:boolean;
}) {
  const {active,allowedModules,loading,switching,error,tenants,switchTo} = useP6Tenant();
  const english = useP6SelectorLanguage()==="EN";
  const labels = copy[english?"EN":"FR"];
  const {scope:conversationScope,turns,add,reset,restoreAnswer} = usePulseConversation();
  const id=useId();
  const input=useRef<HTMLTextAreaElement>(null);
  const log=useRef<HTMLDivElement>(null);
  const request=useRef<AbortController | null>(null);
  const [draft,setDraft]=useState("");
  const [provider,setProvider]=useState<PulseChatProvider|null>(null);
  const [scope,setScope]=useState<AnalysisScope>("page");
  const [manualDomain,setManualDomain]=useState("");
  const [projectReferences,setProjectReferences]=useState("");
  const [manualClient,setManualClient]=useState("");
  const [manualPeriod,setManualPeriod]=useState("");
  const [scopeError,setScopeError]=useState(false);
  const usePageContext=scope==="page";
  const [pending,setPending]=useState<{question:string;provider:boolean;archive?:boolean}|null>(null);
  const [options,setOptions]=useState<"context"|"advanced"|null>(null);
  const [directory,setDirectory]=useState<ContextDirectory|null>(null);
  const routeLabels=routingCopy[english?"EN":"FR"];
  const citationLabels={project:labels.project,dates:labels.dates,tasks:labels.tasks,risks:labels.risks,actions:labels.actions};
  const ready=active && (active.id===orgId||active.slug===orgId) && !loading && !switching && !error
    && allowedModules.includes("ai") && allowedModules.includes("documents");

  const organizationId=ready?active.id:null;
  const needsDirectory=Boolean(organizationId&&conversationScope&&options==="context"&&["project","projects","client"].includes(scope)
    &&(allowedModules.includes("projects")||allowedModules.includes("finance")));
  const directoryReady=directory?.scope===conversationScope && directory!==null;
  const directoryProjects=directoryReady?directory.projects:[];
  const directoryClients=[...new Map(directoryProjects.flatMap(item=>item.client_id&&item.client_name
    ?[[item.client_id,item.client_name] as const]:[]))].sort((a,b)=>a[1].localeCompare(b[1]));

  const replayableTurns=turns.filter(turn=>turn.restored&&turn.replay);
  useEffect(()=>()=>request.current?.abort(),[conversationScope,orgId]);
  useEffect(()=>{
    const scroller=compact?log.current?.closest("[popover]"):log.current;
    if (scroller&&(turns.length||pending)) scroller.scrollTop=scroller.scrollHeight;
  },[compact,turns,pending]);
  useEffect(()=>{
    if (!needsDirectory||!organizationId||directoryReady) return;
    const controller=new AbortController();
    void (async () => {
      try {
        const {createClient}=await import("@/lib/supabase/client");
        if (controller.signal.aborted) return;
        const result=await createClient().from("project_projects").select("id,code,name,client_id,client_name")
          .eq("organization_id",organizationId).is("archived_at",null).order("code").order("id")
          .limit(directoryLimit+1).abortSignal(controller.signal);
        if (result.error) throw result.error;
        if (!controller.signal.aborted) setDirectory({scope:conversationScope,projects:result.data.slice(0,directoryLimit),
          limited:result.data.length>directoryLimit,failed:false});
      } catch {
        if (!controller.signal.aborted) setDirectory({scope:conversationScope,projects:[],limited:false,failed:true});
      }
    })();
    return ()=>controller.abort();
  },[conversationScope,directoryReady,needsDirectory,organizationId]);

  function newConversation() {
    request.current?.abort();
    request.current=null;
    setPending(null);
    setDraft("");
    setOptions(null);
    setProvider(null);
    setScope("page");
    setManualDomain("");
    setProjectReferences("");
    setManualClient("");
    setManualPeriod("");
    setScopeError(false);
    reset();
    input.current?.focus();
  }

  async function refreshArchivedAnswers(selected:readonly PulseChatTurn[]) {
    if(!ready||!selected.length||request.current) return;
    const controller=new AbortController();
    request.current=controller;
    setPending({question:"",provider:false,archive:true});
    try {
      for (const turn of selected) {
        if (controller.signal.aborted) break;
        if (!turn.restored||!turn.replay) continue;
        try {
          const response=await fetch("/api/organizations/"+encodeURIComponent(orgId)+"/ai/analyze",{
            method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,
            credentials:"same-origin",cache:"no-store",body:JSON.stringify({question:turn.question,...turn.replay}),
          });
          const answer=response.ok ? parseInternalAnswer(await response.json().catch(()=>null),orgId) : undefined;
          if (controller.signal.aborted) break;
          if (answer) restoreAnswer(turn,{status:"refreshed",answer:answer.answer,links:answer.links});
          else restoreAnswer(turn,{status:response.status===401||response.status===403||response.status===404
            ?"denied":"unavailable",links:[]});
        } catch {
          if (!controller.signal.aborted) restoreAnswer(turn,{status:"unavailable",links:[]});
        }
      }
    } finally {
      if(request.current===controller){
        request.current=null;
        setPending(null);
      }
    }
  }

  async function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question=draft.trim();
    if (!ready||!question||question.length>maxQuestion||request.current) return;
    const refs=projectReferences.split(",").map(ref=>assistantProjectReference(ref));
    const distinctRefs = new Set(refs.map(ref=>ref?.toLowerCase()));
    const chosenProject=scope==="project" ? refs[0] : undefined;
    const chosenClient=scope==="client" ? assistantProjectId(manualClient.trim()||client||"") : undefined;
    const chosenProjects=scope==="projects" ? refs.join(",") : undefined;
    const chosenPeriod=manualPeriod || (usePageContext?period:undefined);
    const invalid = (scope==="project"&&(!chosenProject||refs.length!==1)) ||
      (scope==="projects"&&(refs.some(ref=>!ref)||refs.length<2||refs.length>6||distinctRefs.size!==refs.length)) ||
      (scope==="client"&&!chosenClient) || (chosenPeriod&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(chosenPeriod));
    setScopeError(Boolean(invalid));
    if (invalid) return;

    const previous=turns.at(-1);
    const follows=pulseChatIsFollowUp(question);
    const previousAnalysis=follows?previous?.analysisQuestion:undefined;
    const operationalTopic=pulseOperationalTopic(question);
    const lastTopics=previous?.topics??previous?.topic??(usePageContext?initialTopic:undefined);
    const namedReference=pulseChatProjectReference(question);
    const contextualProject=chosenProject??(usePageContext?project:null);
    const contextualClient=chosenClient??(usePageContext?client:null);
    const source=pulseChatSources(question,orgId,allowedModules,lastTopics,{
      project:contextualProject&&assistantProjectId(contextualProject),client:contextualClient,
    });
    const turn:PulseChatTurn={question,topic:source?.topic,topics:source?.topics,links:source?.links??[]};
    const reference=allowedModules.includes("projects")&&(scope==="page"||scope==="project")
      ? namedReference??(provider||scope==="project"||source?.topic.domain==="project"
        ? contextualProject??previous?.facts?.projectId
        : null)
      : null;
    const businessQuestion=Boolean(operationalTopic)||manualDomain==="finance"||Boolean(previousAnalysis)||source?.topics.some(topic=>topic.domain==="finance");
    const readProject=Boolean(reference&&(provider||!businessQuestion));
    setDraft("");
    if (provider&&!reference) {
      turn.providerFailure="project";
      add(turn);
      input.current?.focus();
      return;
    }

    const controller=new AbortController();
    request.current=controller;
    setPending({question,provider:Boolean(provider)});
    try {
      if(!readProject){
        const replayPageKey=JSON.stringify([initialTopic?.domain,initialTopic?.intent,project,client,period]);
        const samePage=previous?.replayPageKey===replayPageKey;
        const resumeWithoutPage=previous?.restored&&!contextualProject&&!contextualClient&&!period;
        const retainedContext=previousAnalysis&&scope==="page"&&!manualDomain&&!manualPeriod&&(samePage||resumeWithoutPage)
          ?previous?.replay?.context:undefined;
        const context=pulseChatReplaySelection(question,retainedContext??{
          ...(manualDomain?{domain:manualDomain}:usePageContext&&initialTopic?{domain:initialTopic.domain}:{}),
          ...(scope!=="page"?{scope}:{}),
          ...(chosenProjects?{project:chosenProjects}:{}),
          ...((scope==="page"||scope==="project")&&contextualProject?{project:contextualProject}:{}),
          ...((scope==="page"||scope==="client")&&contextualClient?{client:contextualClient}:{}),
          ...(chosenPeriod?{period:chosenPeriod}:{}),
        });
        if (scope==="page"&&!manualDomain&&!manualPeriod) turn.replayPageKey=replayPageKey;
        turn.replay={language:english?"EN":"FR",context,previousQuestion:previousAnalysis};
        const response=await fetch("/api/organizations/"+encodeURIComponent(orgId)+"/ai/analyze",{
          method:"POST",headers:{"Content-Type":"application/json"},signal:controller.signal,
          credentials:"same-origin",cache:"no-store",
          body:JSON.stringify({question,...turn.replay}),
        });
        const answer=parseInternalAnswer(await response.json().catch(()=>null),orgId);
        turn.internalAnswer=answer?.answer??(response.status===401||response.status===403?labels.insufficient:labels.analysisUnavailable);
        if(answer&&answer.status!=="unsupported") turn.links=answer.links;
        turn.analysisQuestion=pulseReplyAnalysisAnchor(question,previousAnalysis,{ok:response.ok,status:answer?.status});
        return;
      }
      if(!reference)return;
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
        else if(readProject)turn.projectRead="unavailable";
        else turn.internalAnswer=labels.analysisUnavailable;
      }
    } finally {
      if (request.current===controller) {
        request.current=null;
        setPending(null);
        if (!controller.signal.aborted) {
          add(turn);
          input.current?.focus();
        }
      }
    }
  }

  if (!ready) return null;

  const messageClass="min-w-0 max-w-[94%] whitespace-pre-wrap break-words [overflow-wrap:anywhere]";
  const userBubble=messageClass+" ml-auto w-fit rounded-2xl rounded-br-md bg-indigo-700 px-3 py-2 text-white dark:bg-indigo-200 dark:text-indigo-950";
  const assistantBubble=messageClass+" space-y-2 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-50";
  const currentPageLabel=[contextLabel,project?routeLabels.selectedProject:null,client?routeLabels.selectedClient:null,period].filter(Boolean).join(" · ");
  const scopeLabels={page:labels.page,portfolio:labels.portfolio,project:labels.projectScope,projects:labels.projects,client:labels.client};
  const allowedDomains=assistantDomains.filter(item=>allowedModules.includes(item.module));
  const domainName=allowedDomains.find(item=>item.id===manualDomain);
  const activeContext=[
    usePageContext?currentPageLabel||labels.page:scopeLabels[scope],
    domainName?(english?domainsEn[domainName.id]??domainName.label:domainName.label):null,
    manualPeriod,
  ].filter(Boolean).join(" · ");
  const availableProjects=directoryProjects.filter(item=>!projectReferences.split(",").some(reference=>reference.trim().toLowerCase()===item.code.toLowerCase()));
  const contextInput="min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900";

  return <section className={"flex min-w-0 flex-col text-slate-950 dark:text-slate-50 "+(compact?"":goldenPanelClassName)} aria-labelledby={id}>
    <header className="shrink-0 space-y-2 px-3 py-2.5 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
            <P6PulseIcon aria-hidden className="size-5"/>
          </span>
          P6ONE Pulse
        </h2>
        <P6Button variant="ghost" onClick={newConversation} className="!min-h-8 !px-2 !py-1 !text-xs">
          <Plus aria-hidden className="size-4"/>{labels.reset}
        </P6Button>
      </div>
      <P6PulseHistoryControl key={conversationScope} english={english} pending={Boolean(pending)} onResume={()=>{setProvider(null);setDraft("");setOptions(null);setScope("page");setManualDomain("");setProjectReferences("");setManualClient("");setManualPeriod("");setScopeError(false);}}/>
      {replayableTurns.length>1&&<P6Button variant="secondary" disabled={Boolean(pending)}
        onClick={()=>void refreshArchivedAnswers(replayableTurns)}>{labels.refreshHistory}</P6Button>}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
        <span className="me-auto min-w-0 break-words">{activeContext}</span>
        <P6Button variant="ghost" className="!min-h-7 !px-1.5 !py-0.5 !text-xs" aria-expanded={options==="context"}
          aria-controls={options==="context"?id+"-context":undefined} onClick={()=>{setOptions(options==="context"?null:"context");}}>
          {routeLabels.switchContext}
        </P6Button>
        {allowedModules.includes("projects")&&<P6Button variant="ghost" className="!min-h-7 !px-1.5 !py-0.5 !text-xs"
          aria-expanded={options==="advanced"} aria-controls={options==="advanced"?id+"-advanced":undefined}
          onClick={()=>{setOptions(options==="advanced"?null:"advanced");}}>
          {labels.advanced}{provider?" · "+providerNames[provider]:""}
        </P6Button>}
        {options==="context"&&<fieldset id={id+"-context"} className="grid w-full gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-2 dark:bg-slate-800" disabled={Boolean(pending)}>
            {(tenants??[]).length>1&&<label className="grid gap-1">{labels.organization}<select className={contextInput} value={active.id} onChange={event=>void switchTo(event.target.value)}>
              {tenants.map(tenant=><option key={tenant.id} value={tenant.id}>{tenant.name}</option>)}
            </select></label>}
            <label className="grid gap-1">{labels.domain}<select className={contextInput} value={manualDomain} onChange={event=>setManualDomain(event.target.value)}>
              <option value="">{labels.autoDomain}</option>
              {allowedDomains.map(domain=><option key={domain.id} value={domain.id}>{english?domainsEn[domain.id]??domain.label:domain.label}</option>)}
            </select></label>
            <label className="grid gap-1">{labels.scope}<select className={contextInput} value={scope} onChange={event=>{setScope(event.target.value as AnalysisScope);setScopeError(false);}}>
              {Object.entries(scopeLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select></label>
            <label className="grid gap-1">{labels.period}<input type="month" className={contextInput} value={manualPeriod} onChange={event=>setManualPeriod(event.target.value)}/></label>
            {(scope==="project"||scope==="projects")&&<>
              {availableProjects.length>0&&<label className="grid gap-1 sm:col-span-2">
                {scope==="project"?labels.projectScope:labels.chooseProject}
                <select className={contextInput} value="" disabled={scope==="projects"&&projectReferences.split(",").filter(ref=>ref.trim()).length>=6}
                  onChange={event=>{
                    const selected=event.target.value;
                    if (selected) setProjectReferences(previous=>scope==="project"?selected:[previous.trim(),selected].filter(Boolean).join(", "));
                  }}>
                  <option value="">{scope==="project"?labels.referenceHint:labels.chooseProject}</option>
                  {availableProjects.map(item=><option key={item.id} value={item.code}>{item.code} · {item.name}</option>)}
                </select>
              </label>}
              <label className="grid gap-1 sm:col-span-2">{labels.references}
                <input className={contextInput} maxLength={480} value={projectReferences} onChange={event=>setProjectReferences(event.target.value)}
                  placeholder={scope==="project"?labels.referenceHint:labels.severalHint}/>
              </label>
            </>}
            {scope==="client"&&(directoryClients.length?<label className="grid gap-1 sm:col-span-2">{labels.client}
              <select className={contextInput} value={manualClient||client||""} onChange={event=>setManualClient(event.target.value)}>
                <option value="">{labels.chooseClient}</option>
                {client&&!directoryClients.some(([id])=>id===client)&&<option value={client}>{routeLabels.selectedClient}</option>}
                {directoryClients.map(([id,name])=><option key={id} value={id}>{name}</option>)}
              </select>
            </label>:<label className="grid gap-1 sm:col-span-2">{labels.client}
              <input className={contextInput} maxLength={36} value={manualClient} onChange={event=>setManualClient(event.target.value)} placeholder={client??labels.clientHint}/>
            </label>)}
            {needsDirectory&&(!directoryReady||directory.failed||directory.limited)&&<p role="status" className="sm:col-span-2">
              {!directoryReady?labels.directoryLoading:directory.failed?labels.directoryUnavailable:labels.directoryLimited}
            </p>}
          </fieldset>}
        {options==="advanced"&&allowedModules.includes("projects")&&<label id={id+"-advanced"} className="grid w-full gap-1 rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
          {routeLabels.mode}
          <select value={provider??""} disabled={Boolean(pending)} className={contextInput}
            onChange={event=>{
              const value=event.target.value;
              setProvider(Object.hasOwn(providerNames,value)?value as PulseChatProvider:null);
            }}>
            <option value="">{routeLabels.internal}</option>
            {Object.entries(providerNames).map(([value,label])=><option key={value} value={value}>{label} · BYOK</option>)}
          </select>
        </label>}
        {!compact&&<Link className={goldenSecondaryButtonClassName+" !min-h-8"} prefetch={false}
          href={"/"+encodeURIComponent(orgId)+"/p6one-ai?ai_area=providers"}>
          {english?"AI providers":"Fournisseurs IA"}
        </Link>}
      </div>
    </header>
    <div ref={log} role="log" aria-live="polite" aria-label={labels.history}
      className={"min-w-0 space-y-3 border-y border-slate-200 bg-slate-100/75 px-3 py-3 text-sm leading-relaxed dark:border-slate-700 dark:bg-slate-950/70 sm:px-4 "+(compact?"":"max-h-[min(32rem,62dvh)] overflow-y-auto")}>
      <div className={assistantBubble}>
        <p>{labels.welcome}</p>
        {!turns.length&&!provider&&<p className="text-xs leading-snug text-slate-700 dark:text-slate-200">{labels.available}</p>}
      </div>
      {turns.map((turn,index)=><article key={turn.archiveId??index} className="space-y-2">
        <p className={userBubble}>
          <span className="sr-only">{labels.you}: </span>{turn.question}
        </p>
        <div className={assistantBubble}>
          {turn.restored&&<div>
            <p>{turn.replayStatus==="refreshed"?labels.recomputed:turn.replayStatus==="denied"
              ?labels.historyDenied:turn.replayStatus==="unavailable"?labels.analysisUnavailable:labels.restored}</p>
            {turn.replay&&<P6Button variant="ghost" disabled={Boolean(pending)}
              onClick={()=>void refreshArchivedAnswers([turn])}>{labels.recompute}</P6Button>}
            <P6Button variant="ghost" disabled={Boolean(pending)} onClick={()=>{setProvider(null);setDraft(turn.question);input.current?.focus();}}>{labels.rerun}</P6Button>
          </div>}
          {turn.internalAnswer&&<p>{turn.internalAnswer}</p>}
          {!turn.restored&&!turn.internalAnswer&&!turn.reply&&!turn.providerFailure&&!turn.projectRead&&<p>{turn.facts?labels.projectSummary:turn.links.length?labels.guidance:labels.guide}</p>}
          {turn.providerFailure&&<p role="status">{routeLabels.errors[turn.providerFailure]}</p>}
          {turn.projectRead&&<p>{labels[turn.projectRead]}</p>}
          {turn.reply&&<>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{providerNames[turn.reply.provider]} · {turn.reply.model}</p>
            <p>{turn.reply.text}</p>
            {[{title:routeLabels.citations,items:turn.reply.citations.flatMap(key=>Object.hasOwn(citationLabels,key)?[citationLabels[key as keyof typeof citationLabels]]:[])},{title:routeLabels.recommendations,items:turn.reply.recommendations},
              {title:routeLabels.proposedActions,items:turn.reply.proposedActions}].map(({title,items})=>items.length>0&&
              <div key={title}><p className="text-xs font-semibold">{title}</p>
                <ul className="list-disc space-y-1 pl-5 text-xs">{items.map((item,index)=><li key={index}>{item}</li>)}</ul>
              </div>)}
          </>}
          {turn.facts&&<div>
            <Link className={goldenSecondaryButtonClassName+" !min-h-8 max-w-full break-words"} prefetch={false} href={"/"+encodeURIComponent(orgId)+"/projects/"+encodeURIComponent(turn.facts.projectId)}>
              {turn.facts.code} · {turn.facts.name}
            </Link>
            {turn.facts.coverage==="directory"?<p className="mt-1 text-xs">{labels.emptyFacts}</p>:
              <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {(["tasks","risks","actions"] as const).map(metric=>typeof turn.facts?.[metric]==="number"&&<div key={metric} className="flex gap-1">
                  <dt>{labels[metric]}</dt><dd>{formatP6Number(turn.facts[metric],{locale:english?"en":"fr"})}</dd>
                </div>)}
              </dl>}
          </div>}
          {turn.links.length>0&&<details className="text-xs text-slate-700 dark:text-slate-200">
            <summary className="w-fit cursor-pointer rounded py-0.5 font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500">
              {labels.sources} ({turn.links.length})
            </summary>
            <ul className="mt-1 flex flex-wrap gap-1.5">{turn.links.map(link=><li className="min-w-0" key={link.href}>
              <Link className={goldenSecondaryButtonClassName+" !min-h-8 max-w-full !px-2"} href={link.href} prefetch={false}>
                {english?assistantSourceLabelsEn[link.label]??link.label:link.label}
              </Link>
            </li>)}</ul>
          </details>}
          {!turn.restored&&!pending&&!provider&&turn.analysisQuestion&&index===turns.length-1&&<P6Button variant="ghost"
            className="!min-h-7 !px-1.5 !py-0.5 !text-xs"
            onClick={()=>{setDraft(labels.followUp);input.current?.focus();}}>
            {labels.followUp}
          </P6Button>}
        </div>
      </article>)}
      {pending&&<div className="space-y-2">
        {!pending.archive&&<p className={userBubble}>{pending.question}</p>}
        <p role="status" className={assistantBubble}>{pending.provider?routeLabels.waiting:labels.lookup}</p>
      </div>}
    </div>
    <footer className={"shrink-0 space-y-1.5 px-3 py-2 sm:px-4 "+(compact?"sticky bottom-0 border-t border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900":"")}>
      {scopeError&&<p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{labels.invalidScope}</p>}
      {provider&&<p id={id+"-provider"} className="text-xs leading-snug text-slate-800 dark:text-slate-200">{routeLabels.warning}</p>}
      <form onSubmit={event=>void send(event)} className="flex min-w-0 items-end gap-1.5 rounded-xl border border-slate-400 bg-white p-1.5 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-400/40 dark:border-slate-500 dark:bg-slate-950 dark:focus-within:border-indigo-400">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{labels.input}</span>
          <textarea ref={input} autoFocus={compact} rows={2} maxLength={maxQuestion} value={draft} onChange={event=>setDraft(event.target.value)}
            onKeyDown={event=>{
              if (event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={labels.placeholder} className="block min-h-10 max-h-20 w-full resize-none rounded-md border-0 bg-transparent px-2 py-1.5 text-base leading-snug text-slate-950 placeholder:text-slate-600 focus:outline-none sm:text-sm dark:text-slate-50 dark:placeholder:text-slate-400"/>
        </label>
        <P6Button type="submit" variant="primary" disabled={!draft.trim()||Boolean(pending)}
          aria-describedby={provider?id+"-provider":undefined} className="min-h-10 shrink-0 !px-3 !text-xs">
          <Send aria-hidden className="size-4"/>{provider?routeLabels.sendVia+" "+providerNames[provider]:labels.send}
        </P6Button>
      </form>
    </footer>
  </section>;
}
