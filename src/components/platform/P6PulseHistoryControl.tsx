'use client';

import {useId,useState} from 'react';
import {P6Button} from '@/components/p6/P6Primitives';
import {usePulseConversation} from './P6PulseConversationSession';

const translations={
  FR:{
    title:'Conversations enregistrées', note:'Vos questions sont consultables pendant 30 jours. Relancez une question pour obtenir une réponse selon vos accès actuels.',
    contextNote:'Les questions et le contexte sont conservés pendant 30 jours. Les réponses internes peuvent être recalculées selon vos accès actuels.',contextOptIn:'Enregistrer mes questions et le contexte',
    empty:'Aucune conversation enregistrée.', loading:'Chargement de l’historique…', unavailable:'Historique non disponible pour cette session.',
    limited:'La liste contient déjà 30 conversations. Supprimez une conversation pour libérer une place.',
    optIn:'Enregistrer mes questions', enabled:'Enregistrement activé pour cette conversation.', saveFailed:'Les questions n’ont pas pu être enregistrées.',
    unnamed:'Conversation Pulse', resume:'Reprendre', rename:'Renommer', save:'Enregistrer', remove:'Supprimer', cancel:'Annuler',
    confirm:'Supprimer cette conversation ?', retry:'Réessayer', label:'Nom de la conversation',
  },
  EN:{
    title:'Saved conversations', note:'Your questions are available for 30 days. Run a question again for an answer based on your current access.',
    contextNote:'Questions and context are kept for 30 days. Internal answers can be refreshed using your current access.',contextOptIn:'Save my questions and context',
    empty:'No saved conversations.', loading:'Loading conversation history…', unavailable:'History is unavailable for this session.',
    limited:'The list already contains 30 conversations. Delete a conversation to make space.',
    optIn:'Save my questions', enabled:'Saving is on for this conversation.', saveFailed:'The questions could not be saved.',
    unnamed:'Pulse conversation', resume:'Resume', rename:'Rename', save:'Save', remove:'Delete', cancel:'Cancel',
    confirm:'Delete this conversation?', retry:'Retry', label:'Conversation name',
  },
} as const;

export function P6PulseHistoryControl({english,pending,onResume}:{english:boolean;pending:boolean;onResume:()=>void}){
  const copy=translations[english?'EN':'FR'];
  const {archive,threadId,resume,erase,saving,enableSaving}=usePulseConversation();
  const renameId=useId();
  const [editing,setEditing]=useState<{id:string;title:string}|null>(null);
  const [deleting,setDeleting]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [saveError,setSaveError]=useState(false);
  if(!archive.enabled) return null;
  const disabled=pending||busy;
  async function process(command:()=>Promise<boolean>,done?:()=>void){
    setBusy(true);
    try{if(await command())done?.();}
    finally{setBusy(false);}
  }
  return <details className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800" onToggle={event=>{
    if(event.currentTarget.open)void archive.load();
  }}>
    <summary className="w-fit cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500">{copy.title}</summary>
    <p className="mt-2 text-slate-700 dark:text-slate-200">{archive.supportsContext?copy.contextNote:copy.note}</p>
    {archive.status==='ready' && (saving
      ? <p role="status">{copy.enabled}</p>
      : <P6Button variant="secondary" disabled={disabled} onClick={()=>void process(async ()=>{
          const saved=await enableSaving();
          setSaveError(!saved);
          return saved;
        })}>{archive.supportsContext?copy.contextOptIn:copy.optIn}</P6Button>)}
    {saveError&&<p role="status">{copy.saveFailed}</p>}
    {archive.status==='loading'&&<p role="status">{copy.loading}</p>}
    {archive.status==='ready'&&archive.threads.length===0&&<p role="status">{copy.empty}</p>}
    {(archive.status==='unavailable'||archive.status==='limited')&&<div role="status" className="mt-2 flex flex-wrap items-center gap-1">
      <span>{copy[archive.status]}</span><P6Button variant="ghost" onClick={()=>void archive.load()}>{copy.retry}</P6Button>
    </div>}
    <ul className="mt-2 space-y-2">
      {archive.threads.map(thread=><li key={thread.id} className="rounded-md border border-slate-200 p-2 dark:border-slate-700" aria-current={threadId===thread.id?'true':undefined}>
        <p className="break-words font-semibold">{thread.title||copy.unnamed}</p>
        <time dateTime={thread.updatedAt} className="text-slate-700 dark:text-slate-200">{new Date(thread.updatedAt).toLocaleDateString(english?'en':'fr')}</time>
        {editing?.id===thread.id ? <div className="mt-1 flex flex-wrap items-center gap-1">
          <label htmlFor={renameId} className="sr-only">{copy.label}</label>
          <input id={renameId} className="min-w-0 rounded border border-slate-400 px-1.5 py-1" maxLength={100} value={editing.title}
            onChange={event=>setEditing({...editing,title:event.target.value})}/>
          <P6Button variant="secondary" disabled={disabled||!editing.title.trim()} onClick={()=>void process(
            ()=>archive.write({action:'rename',threadId:thread.id,text:editing.title.trim()}),()=>setEditing(null))}>{copy.save}</P6Button>
          <P6Button variant="ghost" disabled={disabled} onClick={()=>setEditing(null)}>{copy.cancel}</P6Button>
        </div>:deleting===thread.id ? <div className="mt-1 flex flex-wrap items-center gap-1">
          <span>{copy.confirm}</span>
          <P6Button variant="secondary" disabled={disabled} onClick={()=>void process(()=>erase(thread.id),()=>setDeleting(null))}>{copy.remove}</P6Button>
          <P6Button variant="ghost" disabled={disabled} onClick={()=>setDeleting(null)}>{copy.cancel}</P6Button>
        </div>:<div className="mt-1 flex flex-wrap gap-1">
          <P6Button variant="ghost" disabled={disabled||threadId===thread.id} onClick={()=>void process(()=>resume(thread.id),onResume)}>{copy.resume}</P6Button>
          <P6Button variant="ghost" disabled={disabled} onClick={()=>{setDeleting(null);setEditing({id:thread.id,title:thread.title});}}>{copy.rename}</P6Button>
          <P6Button variant="ghost" disabled={disabled} onClick={()=>{setEditing(null);setDeleting(thread.id);}}>{copy.remove}</P6Button>
        </div>}
      </li>)}
    </ul>
  </details>;
}
