"use client";

import {createContext,useContext,useState,type ReactNode} from "react";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import type {AssistantProjectFacts} from "@/lib/business/assistantProjectFacts";
import {pulseChatIsFollowUp,type PulseChatTopic} from "@/lib/business/pulseChatContext";
import {readPulseHistoryCommand} from "@/lib/business/pulsePromptHistory";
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
  const [history,setHistory] = useState<{scope:string;turns:readonly PulseChatTurn[];threadId?:string;saving?:boolean}>({scope,turns:emptyTurns});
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
      const threadId=history.threadId??crypto.randomUUID();
      const sessionTurns=history.turns.filter(turn=>!turn.restored);
      const commands=sessionTurns.map((turn,index)=>readPulseHistoryCommand({
        action:"append",threadId,turnId:crypto.randomUUID(),text:turn.question,start:!history.threadId&&index===0,
      }));
      if(commands.some(command=>command?.action!=="append")) return false;
      for(const command of commands){
        if(command?.action==="append" && !await archive.write(command)) return false;
      }
      setHistory(previous=>previous.scope===scope?{...previous,saving:true,threadId:sessionTurns.length||history.threadId?threadId:undefined}:previous);
      return true;
    },
    add: turn => {
      if (!scope) return;
      const previousId=history.scope===scope?history.threadId:undefined;
      const saving=archive.enabled&&history.saving===true;
      const threadId=saving?previousId??crypto.randomUUID():previousId;
      setHistory(previous => previous.scope===scope ? ({
        scope,threadId,saving,
        turns: [...previous.turns,turn].slice(-maxTurns),
      }) : previous);
      if(saving&&threadId) void archive.write({action:"append",threadId,turnId:crypto.randomUUID(),text:turn.question,start:!previousId});
    },
    reset: () => setHistory(previous => previous.scope===scope ? {scope,turns:emptyTurns} : previous),
    resume: async threadId=>{
      const prompts=await archive.read(threadId);
      if(!prompts) return false;
      const anchor=prompts.findLast(prompt=>!pulseChatIsFollowUp(prompt.question))?.question;
      setHistory(previous=>previous.scope===scope?{scope,threadId,turns:prompts.map((prompt,index)=>({
        question:prompt.question,links:[],restored:true,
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
