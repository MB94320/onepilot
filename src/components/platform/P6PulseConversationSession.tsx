"use client";

import {createContext,useContext,useState,type ReactNode} from "react";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import type {AssistantProjectFacts} from "@/lib/business/assistantProjectFacts";
import type {PulseChatTopic} from "@/lib/business/pulseChatContext";
import {archivedPulseAnalysisAnchor,readPulseHistoryCommand,type PulseReplay} from "@/lib/business/pulsePromptHistory";
import {usePulsePromptHistory} from "./usePulsePromptHistory";

export type PulseChatProvider = "openai" | "anthropic" | "google";

export type PulseChatReply = {
  text: string;
  provider: PulseChatProvider;
  model: string;
  citations: readonly string[];
  recommendations: readonly string[];
  proposedActions: readonly string[];
};

export type PulseChatTurn = {
  reply?: PulseChatReply;
  internalAnswer?: string;
  restored?: boolean;
  replayStatus?: "refreshed" | "denied" | "unavailable";
  archiveId?: string;
  replay?: PulseReplay;
  replayPageKey?: string;
  analysisQuestion?: string;
  providerFailure?: "configuration" | "budget" | "quota" | "rate" | "unavailable" | "project";
  question: string;
  topic?: PulseChatTopic;
  topics?: readonly PulseChatTopic[];
  links: readonly {label:string;href:string}[];
  facts?: AssistantProjectFacts;
  projectRead?: "missing"|"denied"|"unavailable";
};

const maxTurns = 30;
const emptyTurns: readonly PulseChatTurn[] = [];

const ConversationContext = createContext<{
  scope: string;
  turns: readonly PulseChatTurn[];
  add: (turn:PulseChatTurn) => void;
  reset: () => void;
  restoreAnswer: (turn:PulseChatTurn, outcome: {
    status: NonNullable<PulseChatTurn["replayStatus"]>;
    answer?: string;
    links: PulseChatTurn["links"];
  })=>void;
  archive: ReturnType<typeof usePulsePromptHistory>;
  threadId?: string;
  saving: boolean;
  enableSaving: ()=>Promise<boolean>;
  resume: (threadId:string)=>Promise<boolean>;
  erase: (threadId:string)=>Promise<boolean>;
} | null>(null);

export function P6PulseConversationSession({actorId,simulationScope,children}:{
  actorId?:string;simulationScope?:string;children:ReactNode;
}) {
  const {active,allowedModules,loading,switching,error} = useP6Tenant();
  const scope = actorId && active && !loading && !switching && !error
    ? JSON.stringify([actorId,active.id,simulationScope,[...allowedModules].sort()])
    : "";
  const [history,setHistory] = useState<{scope:string;turns:readonly PulseChatTurn[];threadId?:string;draftThreadId?:string;saving?:boolean}>({scope,turns:emptyTurns});
  if (history.scope!==scope) setHistory({scope,turns:emptyTurns});
  const archive=usePulsePromptHistory(scope,active?.id,actorId,simulationScope==="actual"&&allowedModules.includes("ai")&&allowedModules.includes("documents"));

  return <ConversationContext.Provider value={{
    scope,
    turns: scope && history.scope===scope ? history.turns : emptyTurns,
    threadId: history.scope===scope ? history.threadId : undefined,
    archive,
    saving: history.scope===scope && history.saving===true,
    enableSaving: async ()=>{
      if(!archive.enabled||archive.status!=="ready"||history.scope!==scope) return false;
      const threadId=history.threadId??history.draftThreadId??crypto.randomUUID();
      const sessionTurns=history.turns.filter(turn=>!turn.restored);
      const commands=sessionTurns.map((turn,index)=>readPulseHistoryCommand({
        action:"append",threadId,turnId:turn.archiveId,text:turn.question,start:!history.threadId&&index===0,
        ...(archive.supportsContext&&turn.replay?{replay:turn.replay}:{}),
      }));
      if(commands.some(command=>command?.action!=="append")) return false;
      setHistory(previous=>previous.scope===scope?{...previous,draftThreadId:threadId}:previous);
      for(const command of commands){
        if(command?.action==="append" && !await archive.write(command)) return false;
      }
      setHistory(previous=>previous.scope===scope?{...previous,saving:true,threadId:sessionTurns.length||history.threadId?threadId:undefined}:previous);
      return true;
    },
    add: turn => {
      if (!scope) return;
      const archivedTurn={...turn,archiveId:crypto.randomUUID()};
      const previousId=history.scope===scope?history.threadId:undefined;
      const saving=archive.enabled&&history.saving===true;
      const threadId=saving?previousId??history.draftThreadId??crypto.randomUUID():previousId;
      setHistory(previous => previous.scope===scope ? ({
        scope,threadId,saving,draftThreadId:previous.draftThreadId,
        turns: [...previous.turns,archivedTurn].slice(-maxTurns),
      }) : previous);
      if(saving&&threadId) void archive.write({action:"append",threadId,turnId:archivedTurn.archiveId,text:turn.question,start:!previousId,
        ...(archive.supportsContext&&turn.replay?{replay:turn.replay}:{})});
    },
    restoreAnswer:(turn,outcome)=>setHistory(previous=>previous.scope===scope&&previous.threadId===history.threadId
      ?{...previous,turns:previous.turns.map(item=>item.restored&&item.archiveId===turn.archiveId
        ?{...item,internalAnswer:outcome.answer,links:outcome.links,replayStatus:outcome.status}:item)}
      :previous),
    reset: () => setHistory(previous => previous.scope===scope ? {scope,turns:emptyTurns} : previous),
    resume: async threadId=>{
      const prompts=await archive.read(threadId);
      if(!prompts) return false;
      const anchor=archivedPulseAnalysisAnchor(prompts);
      setHistory(previous=>previous.scope===scope?{scope,threadId,turns:prompts.map((prompt,index)=>({
        question:prompt.question,links:[],restored:true,archiveId:prompt.id,replay:prompt.replay,
        ...(index===prompts.length-1&&anchor?{analysisQuestion:anchor}:{}),
      }))}:previous);
      return true;
    },
    erase: async threadId=>{
      if(!await archive.write({action:"delete",threadId})) return false;
      setHistory(previous=>previous.scope===scope&&previous.threadId===threadId?{scope,turns:emptyTurns}:previous);
      return true;
    },
  }}>{children}</ConversationContext.Provider>;
}

export function usePulseConversation() {
  const context = useContext(ConversationContext);
  if (!context) throw new Error("P6PulseConversationSession requis.");
  return context;
}
