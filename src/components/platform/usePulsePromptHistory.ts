'use client';

import {useEffect,useRef,useState} from 'react';
import {readPulsePrompt,readPulsePromptThread,type PulseHistoryCommand,type PulsePromptThread,type PulsePrompt} from '@/lib/business/pulsePromptHistory';

const emptyThreads:readonly PulsePromptThread[]=[];
type RequestScope={scope:string;organizationId:string;actorId:string};
type HistoryState={scope:string;supportsContext?:boolean;threads:readonly PulsePromptThread[];status:'idle'|'loading'|'ready'|'unavailable'|'limited'};

async function requestHistory(scope:RequestScope,command:PulseHistoryCommand){
  const response=await fetch('/api/organizations/'+encodeURIComponent(scope.organizationId)+'/ai/history',{
    method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',
    body:JSON.stringify({actorId:scope.actorId,command}),
  });
  if(!response.ok) throw Error(response.status===409?'limited':'unavailable');
  const body:unknown=await response.json();
  if(!body||typeof body!=='object'||!('data' in body)) throw Error('unavailable');
  return {data:body.data,supportsContext:'supportsContext' in body&&body.supportsContext===true};
}

export function usePulsePromptHistory(scope:string,organizationId:string|undefined,actorId:string|undefined,enabled:boolean) {
  const requestScope=enabled&&scope&&organizationId&&actorId?{scope,organizationId,actorId}:null;
  const activeScope=useRef(scope);
  const writeQueue=useRef<Promise<void>>(Promise.resolve());
  const [history,setHistory]=useState<HistoryState>({scope,threads:emptyThreads,status:'idle'});
  useEffect(()=>{
    activeScope.current=scope;
    return ()=>{activeScope.current='';};
  },[scope]);
  const current:HistoryState=history.scope===scope?history:{scope,threads:emptyThreads,status:'idle'};

  function report(error:unknown) {
    if(activeScope.current!==scope) return;
    const status=error instanceof Error&&error.message==='limited'?'limited':'unavailable';
    setHistory(previous=>({scope,threads:previous.scope===scope?previous.threads:emptyThreads,supportsContext:previous.scope===scope&&previous.supportsContext,status}));
  }

  async function load() {
    if(!requestScope) return;
    setHistory({...current,status:'loading'});
    try{
      const {data,supportsContext}=await requestHistory(requestScope,{action:'list'});
      if(!Array.isArray(data)||data.length>30) throw Error('unavailable');
      const threads=data.map(readPulsePromptThread);
      if(threads.some(thread=>thread===null)) throw Error('unavailable');
      if(activeScope.current===scope) setHistory({scope,threads:threads.filter(thread=>thread!==null),status:'ready',supportsContext});
    }catch(error){report(error);}
  }

  async function read(threadId:string):Promise<PulsePrompt[]|null>{
    if(!requestScope) return null;
    try{
      await writeQueue.current;
      if(activeScope.current!==scope) return null;
      const {data}=await requestHistory(requestScope,{action:'read',threadId});
      if(!Array.isArray(data)||data.length>30) throw Error('unavailable');
      const prompts=data.map(readPulsePrompt);
      if(prompts.some(prompt=>prompt===null)) throw Error('unavailable');
      return activeScope.current===scope?prompts.filter(prompt=>prompt!==null):null;
    }catch(error){report(error);return null;}
  }

  function write(command:Extract<PulseHistoryCommand,{action:'append'|'rename'}>|{action:'delete';threadId:string}) {
    if(!requestScope) return Promise.resolve(false);
    const commit=async()=>{
      if(activeScope.current!==scope) return false;
      try{
        const {data}=await requestHistory(requestScope,command);
        if(activeScope.current!==scope) return false;
        const thread=command.action==='delete'?null:readPulsePromptThread(data);
        if(command.action!=='delete'&&!thread) throw Error('unavailable');
        setHistory(previous=>{
          const remaining=previous.scope===scope?previous.threads.filter(item=>item.id!==command.threadId):[];
          const threads=thread?[thread,...remaining].sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt)||a.id.localeCompare(b.id)):remaining;
          return {scope,threads,status:'ready',supportsContext:previous.scope===scope&&previous.supportsContext};
        });
        return true;
      }catch(error){report(error);return false;}
    };
    const queued=writeQueue.current.then(commit);
    writeQueue.current=queued.then(()=>undefined);
    return queued;
  }

  return {enabled:requestScope!==null,threads:requestScope?current.threads:emptyThreads,status:current.status,supportsContext:current.supportsContext===true,load,read,write};
}
