"use client";

import {useState,type FormEvent} from "react";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6SectionCard} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import type {RetentionDraft,RetentionDraftPage} from "@/lib/admin/adminPlatformRetentionDrafts";
import {readPlatformRetentionDrafts,savePlatformRetentionDraft} from "@/lib/server/admin/platformRetentionDraftActions";

const copy={
 FR:{title:"Brouillons de conservation DEMO",scope:"Préparez une durée de conservation et sa justification pour une catégorie de recette. Chaque règle reste en brouillon. Son archivage classe la règle sans toucher aux données.",
  create:"Créer un brouillon",update:"Modifier",archive:"Archiver",confirm:"Confirmer l’archivage",close:"Fermer",save:"Enregistrer",
  category:"Catégorie de recette (code qa-)",basis:"Justification de conservation",months:"Durée en mois",reason:"Motif de la modification (12 caractères minimum)",
  empty:"Aucun brouillon sur cette page.",first:"Première page",next:"Page suivante",refresh:"Actualiser",saved:"Modification enregistrée et auditée.",
  conflict:"Le brouillon a changé ou son code existe déjà. Actualisez le registre.",invalid:"Vérifiez les champs.",unavailable:"La modification ou la lecture n’a pas pu être confirmée."},
 EN:{title:"DEMO retention drafts",scope:"Prepare a retention period and its rationale for a test category. Each policy remains a draft. Archiving files away the rule and leaves the data intact.",
  create:"Create a draft",update:"Edit",archive:"Archive",confirm:"Confirm archive",close:"Close",save:"Save",
  category:"Test category (qa- code)",basis:"Retention rationale",months:"Period in months",reason:"Reason for the change (12 characters minimum)",
  empty:"No drafts on this page.",first:"First page",next:"Next page",refresh:"Refresh",saved:"Change saved and audited.",
  conflict:"The draft changed or its code already exists. Refresh the register.",invalid:"Check the form fields.",unavailable:"The change or read could not be confirmed."},
} as const;

type Editor={action:"create"}|{action:"update"|"archive";draft:RetentionDraft};

export function AdminPlatformRetentionDrafts({initial}:{initial:RetentionDraftPage}){
 const labels=copy[useP6SelectorLanguage()==="EN"?"EN":"FR"];
 const [page,setPage]=useState(initial);
 const [cursor,setCursor]=useState<string|null>(null);
 const [editor,setEditor]=useState<Editor|null>(null);
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState<"saved"|"conflict"|"invalid"|"unavailable"|null>(null);
 const draft=editor&&"draft" in editor?editor.draft:null;

 async function reload(after:string|null){
  setBusy(true);setFeedback(null);
  try{
   const next=await readPlatformRetentionDrafts(after);
   if(next){setPage(next);setCursor(after);setEditor(null);}
   else setFeedback("unavailable");
  }catch{setFeedback("unavailable");}
  finally{setBusy(false);}
 }

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||!editor)return;
  const form=new FormData(event.currentTarget);
  setBusy(true);setFeedback(null);
  try{
   const result=await savePlatformRetentionDraft(form);
   if(result.state!=="saved"){setFeedback(result.state);return;}
   setEditor(null);
   const after=editor.action==="create"?null:cursor;
   const latest=await readPlatformRetentionDrafts(after);
   if(latest){setPage(latest);setCursor(after);setFeedback("saved");}
   else setFeedback("unavailable");
  }catch{setFeedback("unavailable");}
  finally{setBusy(false);}
 }

 function open(next:Editor){setEditor(next);setFeedback(null);}
 return <P6SectionCard title={labels.title} description={labels.scope}>
  <div className="space-y-3 text-[13px]">
   <div className="flex flex-wrap gap-2">
    <P6Button disabled={busy} onClick={()=>open({action:"create"})}>{labels.create}</P6Button>
    <P6Button disabled={busy} onClick={()=>void reload(cursor)}>{labels.refresh}</P6Button>
   </div>
   {feedback&&<p role={feedback==="saved"?"status":"alert"}>{labels[feedback]}</p>}
   {editor&&<form key={`${editor.action}:${draft?.category??""}`} onSubmit={submit} className="max-w-xl space-y-3">
    <input type="hidden" name="action" value={editor.action}/>
    {draft&&<><input type="hidden" name="category" value={draft.category}/><input type="hidden" name="revision" value={draft.revision}/>
     <p className="font-mono">{draft.category}</p></>}
    <fieldset disabled={busy} className="grid gap-3">
     {!draft&&<label className="grid gap-1">{labels.category}<input name="category" required maxLength={120} pattern="qa-[a-z0-9]+(?:-[a-z0-9]+)*" className={goldenInputClassName}/></label>}
     {editor.action!=="archive"&&<>
      <label className="grid gap-1">{labels.basis}<input name="basis" required minLength={2} maxLength={240} defaultValue={draft?.basis} className={goldenInputClassName}/></label>
      <label className="grid gap-1">{labels.months}<input name="months" type="number" required min={1} max={1200} step={1} defaultValue={draft?.months} className={goldenInputClassName}/></label>
     </>}
     <label className="grid gap-1">{labels.reason}<textarea name="reason" required minLength={12} maxLength={500} className={goldenInputClassName}/></label>
    </fieldset>
    <div className="flex flex-wrap gap-2">
     <P6Button type="submit" variant="primary" loading={busy} disabled={feedback==="conflict"}>{editor.action==="archive"?labels.confirm:labels.save}</P6Button>
     <P6Button type="button" disabled={busy} onClick={()=>setEditor(null)}>{labels.close}</P6Button>
    </div>
   </form>}
   {page.drafts.length===0?<p>{labels.empty}</p>:<ul className="divide-y divide-slate-200 dark:divide-slate-700">
    {page.drafts.map(row=><li key={row.category} className="flex flex-wrap justify-between gap-2 py-2">
     <div><p className="font-mono">{row.category}</p><p>{labels.months} · {row.months}</p><p>{row.basis}</p></div>
     <div className="flex flex-wrap gap-2"><P6Button disabled={busy} onClick={()=>open({action:"update",draft:row})}>{labels.update}</P6Button>
      <P6Button disabled={busy} onClick={()=>open({action:"archive",draft:row})}>{labels.archive}</P6Button></div>
    </li>)}
   </ul>}
   <div className="flex flex-wrap gap-2">
    {cursor&&<P6Button disabled={busy} onClick={()=>void reload(null)}>{labels.first}</P6Button>}
    {page.nextAfter&&<P6Button disabled={busy} onClick={()=>void reload(page.nextAfter)}>{labels.next}</P6Button>}
   </div>
  </div>
 </P6SectionCard>;
}
