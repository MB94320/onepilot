"use client";

import {useState,type FormEvent} from "react";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6SectionCard} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import type {PlatformPlanDraft,PlatformPlanDraftPage} from "@/lib/admin/adminPlatformPlanDrafts";
import {readPlatformPlanDrafts,savePlatformPlanDraft} from "@/lib/server/admin/platformPlanDraftActions";

const copy={
 FR:{title:"Brouillons d’offres DEMO",scope:"Préparez le nom et la description d’une offre interne avant sa commercialisation. Le brouillon ne peut pas être souscrit.",
  create:"Créer un brouillon",update:"Modifier",archive:"Archiver",confirmArchive:"Confirmer l’archivage",cancel:"Annuler",save:"Enregistrer",
  code:"Code commençant par qa-draft-",name:"Nom",description:"Description interne",reason:"Motif (12 caractères minimum)",
  empty:"Aucun brouillon sur cette page.",first:"Première page",next:"Page suivante",saved:"Modification enregistrée.",
  conflict:"Le brouillon a changé ou son code est déjà utilisé. Actualisez le registre avant de continuer.",
  invalid:"Vérifiez les champs du brouillon.",unavailable:"Les brouillons ne sont pas disponibles pour cette session.",refresh:"Actualiser les brouillons"},
 EN:{title:"DEMO offer drafts",scope:"Prepare a name and description for an internal offer before commercial release. Draft offers cannot be subscribed to.",
  create:"Create a draft",update:"Edit",archive:"Archive",confirmArchive:"Confirm archive",cancel:"Cancel",save:"Save",
  code:"Code starting with qa-draft-",name:"Name",description:"Internal description",reason:"Reason (12 characters minimum)",
  empty:"No drafts on this page.",first:"First page",next:"Next page",saved:"Change saved.",
  conflict:"The draft changed or its code is already in use. Refresh the register before continuing.",
  invalid:"Check the draft fields.",unavailable:"Drafts are unavailable for this session.",refresh:"Refresh drafts"},
} as const;

type Editor={action:"create"}|{action:"update"|"archive";draft:PlatformPlanDraft};

export function AdminPlatformPlanDrafts({initial}:{initial:PlatformPlanDraftPage}){
 const labels=copy[useP6SelectorLanguage()==="EN"?"EN":"FR"];
 const [page,setPage]=useState(initial);
 const [after,setAfter]=useState<string|null>(null);
 const [editor,setEditor]=useState<Editor|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState<"saved"|"conflict"|"invalid"|"unavailable"|null>(null);
 const draft=editor&&"draft" in editor?editor.draft:null;

 async function reload(cursor:string|null){
  setBusy(true);setNotice(null);
  try{
   const results=await readPlatformPlanDrafts(cursor);
   if(results){setPage(results);setAfter(cursor);setEditor(null);}
   else setNotice("unavailable");
  }catch{setNotice("unavailable");}
  finally{setBusy(false);}
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||!editor)return;
  const form=new FormData(event.currentTarget);
  setBusy(true);setNotice(null);
  try{
   const result=await savePlatformPlanDraft(form);
   if(result.state!=="saved"){setNotice(result.state);return;}
   setEditor(null);setNotice("saved");
   const cursor=editor.action==="create"?null:after;
   const results=await readPlatformPlanDrafts(cursor);
   if(results){setPage(results);setAfter(cursor);}
   else{
    setPage(previous=>({...previous,drafts:previous.drafts.flatMap(current=>current.code!==result.draft.code?[current]:
     result.draft.status==="draft"?[result.draft]:[])}));
    setNotice("unavailable");
   }
  }catch{setNotice("unavailable");}
  finally{setBusy(false);}
 }

 function open(next:Editor){setEditor(next);setNotice(null);}
 return <P6SectionCard title={labels.title} description={labels.scope}>
  <div className="space-y-3">
   <div className="flex flex-wrap gap-2">
    <P6Button disabled={busy} onClick={()=>open({action:"create"})}>{labels.create}</P6Button>
    <P6Button disabled={busy} onClick={()=>void reload(after)}>{labels.refresh}</P6Button>
   </div>
   {notice&&<p role={notice==="saved"?"status":"alert"} className="text-[13px]">{labels[notice]}</p>}
   {editor&&<form key={`${editor.action}:${draft?.code??""}`} onSubmit={submit} className="max-w-3xl space-y-3">
    <input type="hidden" name="action" value={editor.action}/>
    {draft&&<><input type="hidden" name="code" value={draft.code}/><input type="hidden" name="revision" value={draft.revision}/>
     <p className="text-[13px] font-semibold">{draft.name} <span className="font-mono font-normal">{draft.code}</span></p></>}
    <fieldset disabled={busy} className="grid gap-2">
     {!draft&&<label className="grid gap-1 text-[13px]">{labels.code}<input name="code" required maxLength={64} pattern="qa-draft-[a-z0-9]+(?:-[a-z0-9]+)*" className={goldenInputClassName}/></label>}
     {editor.action!=="archive"&&<>
      <label className="grid gap-1 text-[13px]">{labels.name}<input name="name" required minLength={2} maxLength={120} defaultValue={draft?.name} className={goldenInputClassName}/></label>
      <label className="grid gap-1 text-[13px]">{labels.description}<textarea name="description" maxLength={500} defaultValue={draft?.description??""} className={goldenInputClassName}/></label>
     </>}
     <label className="grid gap-1 text-[13px]">{labels.reason}<textarea name="reason" required minLength={12} maxLength={500} className={goldenInputClassName}/></label>
    </fieldset>
    <div className="flex flex-wrap gap-2">
     <P6Button type="submit" variant="primary" loading={busy} disabled={notice==="conflict"}>{editor.action==="archive"?labels.confirmArchive:labels.save}</P6Button>
     <P6Button type="button" disabled={busy} onClick={()=>setEditor(null)}>{labels.cancel}</P6Button>
    </div>
   </form>}
   {page.drafts.length===0?<p className="text-[13px]">{labels.empty}</p>:<ul className="divide-y divide-slate-200 text-[13px] dark:divide-slate-700">
    {page.drafts.map(row=><li key={row.code} className="flex flex-wrap justify-between gap-2 py-2">
     <div><p className="font-semibold">{row.name} <span className="font-mono font-normal">{row.code}</span></p>{row.description&&<p>{row.description}</p>}</div>
     <div className="flex flex-wrap gap-2"><P6Button disabled={busy} onClick={()=>open({action:"update",draft:row})}>{labels.update}</P6Button>
      <P6Button disabled={busy} onClick={()=>open({action:"archive",draft:row})}>{labels.archive}</P6Button></div>
    </li>)}
   </ul>}
   <div className="flex flex-wrap gap-2">
    {after&&<P6Button disabled={busy} onClick={()=>void reload(null)}>{labels.first}</P6Button>}
    {page.nextAfter&&<P6Button disabled={busy} onClick={()=>void reload(page.nextAfter)}>{labels.next}</P6Button>}
   </div>
  </div>
 </P6SectionCard>;
}
