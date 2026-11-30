"use client";

import {createContext,useContext,useState,type ReactNode} from "react";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import type {AssistantProjectFacts} from "@/lib/business/assistantProjectFacts";
import type {PulseChatTopic} from "@/lib/business/pulseChatContext";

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
} | null>(null);

export function P6PulseConversationSession({actorId,simulationScope,children}:{
  actorId?:string;simulationScope?:string;children:ReactNode;
}) {
  const {active,allowedModules,loading,switching,error} = useP6Tenant();
  const scope = actorId && active && !loading && !switching && !error
    ? JSON.stringify([actorId,active.id,simulationScope,[...allowedModules].sort()])
    : "";
  const [history,setHistory] = useState<{scope:string;turns:readonly PulseChatTurn[]}>({scope,turns:emptyTurns});
  if (history.scope!==scope) setHistory({scope,turns:emptyTurns});

  return <ConversationContext.Provider value={{
    scope,
    turns: scope && history.scope===scope ? history.turns : emptyTurns,
    add: turn => {
      if (!scope) return;
      setHistory(previous => previous.scope===scope ? ({
        scope,
        turns: [...previous.turns,turn].slice(-maxTurns),
      }) : previous);
    },
    reset: () => setHistory(previous => previous.scope===scope ? {scope,turns:emptyTurns} : previous),
  }}>{children}</ConversationContext.Provider>;
}

export function usePulseConversation() {
  const context = useContext(ConversationContext);
  if (!context) throw new Error("P6PulseConversationSession requis.");
  return context;
}
