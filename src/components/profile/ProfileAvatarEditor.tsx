"use client";
import { useRef, useState } from "react";
import { P6Button, P6Modal } from "@/components/p6/P6Primitives";
import AccountAvatar from "./AccountAvatar";
export function ProfileAvatarEditor({url,name,onRefresh}:{url:string|null;name:string;onRefresh:()=>Promise<void>}) {
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");const input=useRef<HTMLInputElement>(null);
 async function mutate(file?:File){
  setBusy(true);setError("");
  try{const body=new FormData();if(file)body.set("avatar",file);
   const response=await fetch("/api/account/avatar",{method:file?"POST":"DELETE",...(file?{body}:{})});
   if(!response.ok)throw Error("La photo n’a pas pu être mise à jour. Vérifiez le format et le stockage disponible.");
   await onRefresh();setOpen(false);
  }catch(caught){setError(caught instanceof Error?caught.message:"La photo n’a pas pu être mise à jour.");}
  finally{setBusy(false);if(input.current)input.current.value="";}
 }
 return <><button type="button" aria-label="Modifier la photo" title="Modifier la photo" onClick={()=>setOpen(true)} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><AccountAvatar avatarUrl={url} fullName={name} size={56} className="flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-950"/></button>
 <P6Modal title="Modifier la photo" open={open} onClose={()=>{if(!busy)setOpen(false);}} loading={busy}><p className="text-sm">PNG, JPEG ou WebP, maximum 5 Mo. Stockage avatar existant du compte.</p><input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Choisir une photo" onChange={event=>{const file=event.target.files?.[0];if(file)void mutate(file);}}/><div className="flex flex-wrap gap-2"><P6Button disabled={busy} onClick={()=>input.current?.click()}>Remplacer</P6Button>{url&&<P6Button variant="danger" disabled={busy} onClick={()=>void mutate()}>Supprimer</P6Button>}</div>{error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}</P6Modal></>;
}
