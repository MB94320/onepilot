"use client";
import {useContext,type ReactNode} from "react";
import {createPortal} from 'react-dom';
import {P6Button} from "./P6Primitives";
import { useP6SelectorLanguage } from "./p6SelectorLanguage";
import { getP6SurfaceCopy } from "@/lib/p6-ui/surfaceCopy";
import {P6DrawerFooterContext} from './P6DrawerLayout';

export function P6FormFooter({onCancel,onSave,busy=false,disabled=false,saveLabel,secondaryActions,className="",formId,disabledReason,submitValue,readOnly=false,primaryLoading=busy}: {onCancel:()=>void;onSave?:()=>void;busy?:boolean;disabled?:boolean;saveLabel?:string;secondaryActions?:ReactNode;className?:string;formId?:string;disabledReason?:string;submitValue?:string;readOnly?:boolean;primaryLoading?:boolean}) {
  const outlet=useContext(P6DrawerFooterContext);
  const copy = getP6SurfaceCopy(useP6SelectorLanguage());
  const footer=<footer data-p6-form-footer className={`sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white py-3 dark:border-slate-700 dark:bg-slate-900 ${className}`}><P6Button onClick={onCancel} disabled={busy} disabledReason={copy.saving}>{readOnly?copy.close:copy.cancel}</P6Button>{!readOnly&&secondaryActions}{!readOnly&&<P6Button form={formId} value={submitValue} type={onSave?"button":"submit"} onClick={onSave?event=>{const scope=event.currentTarget.closest('[data-p6-drawer]')??event.currentTarget.closest('form');const fields=scope?.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea');if(fields && [...fields].some(field=>!field.reportValidity()))return;onSave();}:undefined} variant="primary" loading={primaryLoading} disabled={disabled||busy} disabledReason={busy?copy.saving:disabledReason??copy.unchanged}>{saveLabel??copy.save}</P6Button>}</footer>;
  return outlet&&(formId||onSave)?createPortal(footer,outlet):footer;
}
