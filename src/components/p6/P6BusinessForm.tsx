'use client';
import {useId,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {P6FormDraftContext,useP6FormDraftScope} from './P6FormDraftContext';
import {P6FormFooter} from "./P6FormFooter";
import {useP6CanonicalDirtyGuard} from "./useP6DirtyGuard";
import {useP6SelectorLanguage} from "./p6SelectorLanguage";
import {getP6SurfaceCopy} from "@/lib/p6-ui/surfaceCopy";
export function P6BusinessForm({dirty,valid,onSave,onCancel,children,disabledReason,submitLabel}:{dirty:boolean;valid:boolean;onSave:()=>Promise<void>;onCancel:()=>void;children:ReactNode;disabledReason?:string;submitLabel?:string}) {
 const copy=getP6SurfaceCopy(useP6SelectorLanguage());
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const id=useId();
 const submitting=useRef(false);
 const drafts=useP6FormDraftScope(busy),formDirty=dirty||drafts.hasInvalidDateDraft;
 const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(formDirty,busy);
 async function submit(e:FormEvent){
  e.preventDefault();
  if(submitting.current||busy||!dirty||!valid||disabledReason||drafts.hasInvalidDateDraft)return;
  submitting.current=true;
  setBusy(true);
  setError('');
  try{await onSave();}
  catch(err){setError(err instanceof Error&&err.message?err.message:copy.saveError);}
  finally{submitting.current=false;setBusy(false);}
 }
 return <P6FormDraftContext.Provider value={drafts.context}><form id={`${id}-form`} data-p6-form data-p6-form-dirty={formDirty} onSubmit={submit} aria-busy={busy} className="space-y-4">{children}{error&&<p id={id} role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}{disabledReason&&<p role="note" className="text-sm text-amber-700 dark:text-amber-300">{disabledReason}</p>}<P6FormFooter formId={`${id}-form`} onCancel={()=>{void canDiscard().then(allowed=>{if(allowed)onCancel();});}} busy={busy} disabled={!dirty||!valid||Boolean(disabledReason)||drafts.hasInvalidDateDraft} disabledReason={disabledReason??(drafts.hasInvalidDateDraft||!valid?copy.invalid:!dirty?copy.unchanged:undefined)} saveLabel={submitLabel}/></form>{confirmation}{drafts.confirmation}</P6FormDraftContext.Provider>;
}
