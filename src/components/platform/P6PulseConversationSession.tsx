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
  providerFailure?: "configuration" | "budget" | "quota" | "rate" | "unavailable" | "project";
  question: string;
  topic?: PulseChatTopic;
  links: readonly {label:string;href:string}[];
  facts?: AssistantProjectFacts;
  projectRead?: "missing"|"denied"|"unavailable";
};

const maxTurns = 30;
const emptyTurns: readonly PulseChatTurn[] = [];

const ConversationContext = createContext<{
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
  const [history,setHistory] = useState<{scope:string;turns:readonly PulseChatTurn[]} | null>(null);
  const turns = scope && history?.scope===scope ? history.turns : emptyTurns;

  return <ConversationContext.Provider value={{
    turns,
    add: turn => {
      if (!scope) return;
      setHistory(previous => ({
        scope,
        turns: [...(previous?.scope===scope ? previous.turns : emptyTurns),turn].slice(-maxTurns),
      }));
    },
    reset: () => setHistory(null),
  }}>{children}</ConversationContext.Provider>;
}

export function usePulseConversation() {
  const context = useContext(ConversationContext);
  if (!context) throw new Error("P6PulseConversationSession requis.");
  return context;
}
