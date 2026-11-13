'use client';
import {useId,type FormEvent,type ReactNode} from 'react';
import {P6FormDraftContext,useP6FormDraftScope} from '@/components/p6/P6FormDraftContext';
import {P6Drawer} from '@/components/p6/P6Primitives';
import {P6FormFooter} from '@/components/p6/P6FormFooter';
import {useP6CanonicalDirtyGuard} from '@/components/p6/useP6DirtyGuard';
/** Golden frame only. The existing Resource transaction, validation, canonical
 * identifier and error handling remain owned by the calling Resource form. */
export function ResourceFormShell({title,description,onClose,onSubmit,dirty,busy,valid,submitLabel,disabledReason,context,children,submitValue,readOnly=false,secondaryActions,afterForm,primaryLoading,primaryDisabledReason,size='xl'}:{title:string;description:string;onClose:()=>void;onSubmit:(event:FormEvent<HTMLFormElement>)=>void|Promise<void>;dirty:boolean;busy:boolean;valid:boolean;submitLabel:string;disabledReason?:string;context?:ReactNode;children:ReactNode;submitValue?:string;readOnly?:boolean;secondaryActions?:(formId:string,submission:{disabled:boolean;disabledReason?:string})=>ReactNode;afterForm?:ReactNode;primaryLoading?:boolean;primaryDisabledReason?:string;size?:'small'|'standard'|'large'|'xl'}){
 const id=useId(),drafts=useP6FormDraftScope(busy);
 const formDirty=!readOnly&&(dirty||drafts.hasInvalidDateDraft);
 const submissionDisabled=busy||readOnly||!valid||drafts.hasInvalidDateDraft;
 const submissionDisabledReason=busy?'Enregistrement en cours.':drafts.hasInvalidDateDraft?'Corrigez la date invalide avant d’enregistrer.':!valid?(disabledReason??'Renseignez les champs obligatoires.'):undefined;
 const {canDiscard,confirmation}=useP6CanonicalDirtyGuard(formDirty,busy);
 return <P6FormDraftContext.Provider value={drafts.context}><P6Drawer title={title} subtitle={description} onClose={onClose} size={size} expandable>
  <form id={id} data-p6-form data-p6-form-dirty={formDirty} aria-busy={busy} onSubmit={event=>{const submitter=(event.nativeEvent as SubmitEvent).submitter;
    const primaryBlocked=primaryDisabledReason&&submitValue!==undefined&&submitter?.getAttribute('value')===submitValue;
    if(submissionDisabled||primaryBlocked){event.preventDefault();return;}
    void onSubmit(event);}} className="space-y-4">
   <fieldset disabled={busy||readOnly} className="min-w-0 space-y-4">{children}</fieldset>
   {context&&<div className="border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">{context}</div>}
   <P6FormFooter formId={id} onCancel={()=>void canDiscard().then(allowed=>{if(allowed)onClose();})} busy={busy} disabled={submissionDisabled||Boolean(primaryDisabledReason)} disabledReason={submissionDisabledReason??primaryDisabledReason} saveLabel={submitLabel} submitValue={submitValue} readOnly={readOnly} primaryLoading={primaryLoading} secondaryActions={secondaryActions?.(id,{disabled:submissionDisabled,disabledReason:submissionDisabledReason})}/>
  </form>
  {afterForm}
 </P6Drawer>{confirmation}{drafts.confirmation}</P6FormDraftContext.Provider>;
}
