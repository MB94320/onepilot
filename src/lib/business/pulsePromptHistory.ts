import {pulseBusinessInput,pulseFinanceScope,type PulseBusinessInput} from './pulseFinanceAnswer.ts';
import {pulseBillingRegisterKinds} from './pulseBillingRegisterAnswer.ts';
import {pulseChatIsFollowUp} from './pulseChatContext.ts';
import {pulseOperationalTopic} from './pulseOperationalTopic.ts';

export type PulsePromptThread = {id:string; title:string; updatedAt:string};
export type PulseReplay = Pick<PulseBusinessInput,'language'|'context'|'previousQuestion'>;
export type PulsePrompt = {id:string; question:string; replay?:PulseReplay};

/** An explicit current business subject wins over an inherited follow-up. */
export function pulseReplyAnalysisAnchor(question: string, previous: string | undefined, reply: {ok: boolean; status?: string}) {
  if (!reply.ok || (reply.status !== "answered" && reply.status !== "insufficient")) return undefined;
  if (pulseHasExplicitBusinessSubject(question)) return question;
  return previous ?? (reply.status === "answered" ? question : undefined);
}

export function pulseHasExplicitBusinessSubject(question:string) {
  return Boolean(pulseOperationalTopic(question)||pulseBillingRegisterKinds(question).length
    ||pulseFinanceScope({question,language:'FR',context:{}}));
}

/** Infer only the next question's subject. Archived replay inputs stay intact. */
export function archivedPulseAnalysisAnchor(prompts:readonly PulsePrompt[]) {
  const latest=prompts.at(-1);
  if (!latest) return undefined;
  if (pulseHasExplicitBusinessSubject(latest.question)) return latest.question;
  return latest.replay?.previousQuestion
    ??prompts.findLast(prompt=>!pulseChatIsFollowUp(prompt.question)||pulseHasExplicitBusinessSubject(prompt.question))?.question;
}

export type PulseHistoryCommand =
  | {action:'list'}
  | {action:'read'|'delete'; threadId:string}
  | {action:'rename'; threadId:string; text:string}
  | {action:'append'; threadId:string; turnId:string; text:string; start:boolean; replay?:PulseReplay};

const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const credentialPattern = /(sk-(?:proj-|ant-)?[a-z0-9_-]{16,}|AIza[a-z0-9_-]{30,}|Bearer +[a-z0-9_.-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i;
const uuid=(value:unknown):value is string=>typeof value==='string' && uuidPattern.test(value);
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object' && value!==null && !Array.isArray(value);
const cleanText=(value:unknown, max:number)=>{
  if(typeof value!=='string') return null;
  const text=value.trim();
  return text && text.length<=max && !credentialPattern.test(text) ? text : null;
};

function readPulseReplay(value:unknown, question:string):PulseReplay|null {
  if(!record(value) || Object.keys(value).some(key=>!['language','context','previousQuestion'].includes(key))) return null;
  if(value.previousQuestion!==undefined && !cleanText(value.previousQuestion,2000)) return null;
  const parsed=pulseBusinessInput({...value,question});
  if(!parsed || Object.values(parsed.context).some(item=>credentialPattern.test(item))) return null;
  return {language:parsed.language,context:parsed.context,...(parsed.previousQuestion?{previousQuestion:parsed.previousQuestion}:{})};
}

export function readPulseHistoryCommand(value:unknown):PulseHistoryCommand|null{
  if(!record(value)) return null;
  const {action,threadId}=value;
  if(action==='list') return {action};
  if(!uuid(threadId)) return null;
  if(action==='read'||action==='delete') return {action,threadId};
  if(action!=='rename'&&action!=='append') return null;
  const text=cleanText(value.text,action==='rename'?100:2000);
  if(!text) return null;
  if(action==='rename') return {action,threadId,text};
  if(!uuid(value.turnId) || typeof value.start!=='boolean') return null;
  const replay=value.replay===undefined?undefined:readPulseReplay(value.replay,text);
  if(replay===null) return null;
  return {action,threadId,text,turnId:value.turnId,start:value.start,...(replay?{replay}:{})};
}

export function readPulsePromptThread(value:unknown):PulsePromptThread|null{
  if(!record(value) || !uuid(value.id) || typeof value.title!=='string'||value.title.length>100
    || typeof value.updatedAt!=='string' || !Number.isFinite(Date.parse(value.updatedAt))) return null;
  return {id:value.id,title:value.title,updatedAt:value.updatedAt};
}

export function readPulsePrompt(value:unknown):PulsePrompt|null{
  if(!record(value)||!uuid(value.id)) return null;
  const question=cleanText(value.question,2000);
  if(!question) return null;
  const replay=value.replay===undefined?undefined:readPulseReplay(value.replay,question);
  return {id:value.id,question,...(replay?{replay}:{})};
}
