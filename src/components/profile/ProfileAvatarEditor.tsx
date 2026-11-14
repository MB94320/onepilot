"use client";
import { useRef, useState } from "react";
import { P6Button, P6Modal } from "@/components/p6/P6Primitives";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import AccountAvatar from "./AccountAvatar";
import { getProfileSecurityCopy } from "./profileSecurityCopy";
export function ProfileAvatarEditor({url,name,onRefresh}:{url:string|null;name:string;onRefresh:()=>Promise<void>}) {
 const copy=getProfileSecurityCopy(useP6SelectorLanguage()).avatar;
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);const input=useRef<HTMLInputElement>(null);
 async function mutate(file?:File){
  setBusy(true);setFailed(false);
  try{const body=new FormData();if(file)body.set("avatar",file);
   const response=await fetch("/api/account/avatar",{method:file?"POST":"DELETE",...(file?{body}:{})});
   if(!response.ok)throw Error('AVATAR_UPDATE_FAILED');
   await onRefresh();setOpen(false);
  }catch{setFailed(true);}
  finally{setBusy(false);if(input.current)input.current.value="";}
 }
 return <><button type="button" aria-label={copy.edit} title={copy.edit} onClick={()=>{setFailed(false);setOpen(true);}} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><span aria-hidden="true"><AccountAvatar avatarUrl={url} fullName={name} size={56} className="flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-950"/></span></button>
 <P6Modal title={copy.edit} open={open} onClose={()=>{if(!busy)setOpen(false);}} loading={busy}><p className="text-sm">{copy.description}</p><input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-label={copy.choose} onChange={event=>{const file=event.target.files?.[0];if(file)void mutate(file);}}/><div className="flex flex-wrap gap-2"><P6Button disabled={busy} onClick={()=>input.current?.click()}>{copy.replace}</P6Button>{url&&<P6Button variant="danger" disabled={busy} onClick={()=>void mutate()}>{copy.remove}</P6Button>}</div>{failed&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{copy.failed}</p>}</P6Modal></>;
}
