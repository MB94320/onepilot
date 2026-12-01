export type PulsePromptThread = {id:string; title:string; updatedAt:string};
export type PulsePrompt = {id:string; question:string};
export type PulseHistoryCommand =
  | {action:'list'}
  | {action:'read'|'delete'; threadId:string}
  | {action:'rename'; threadId:string; text:string}
  | {action:'append'; threadId:string; turnId:string; text:string; start:boolean};

const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const credentialPattern = /(sk-(?:proj-|ant-)?[a-z0-9_-]{16,}|AIza[a-z0-9_-]{30,}|Bearer +[a-z0-9_.-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i;
const uuid=(value:unknown):value is string=>typeof value==='string' && uuidPattern.test(value);
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object' && value!==null && !Array.isArray(value);
const cleanText=(value:unknown, max:number)=>{
  if(typeof value!=='string') return null;
  const text=value.trim();
  return text && text.length<=max && !credentialPattern.test(text) ? text : null;
};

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
  return uuid(value.turnId) && typeof value.start==='boolean'
    ? {action,threadId,text,turnId:value.turnId,start:value.start} : null;
}

export function readPulsePromptThread(value:unknown):PulsePromptThread|null{
  if(!record(value) || !uuid(value.id) || typeof value.title!=='string'||value.title.length>100
    || typeof value.updatedAt!=='string' || !Number.isFinite(Date.parse(value.updatedAt))) return null;
  return {id:value.id,title:value.title,updatedAt:value.updatedAt};
}

export function readPulsePrompt(value:unknown):PulsePrompt|null{
  if(!record(value)||!uuid(value.id)) return null;
  const question=cleanText(value.question,2000);
  return question ? {id:value.id,question}:null;
}
