"use client";
import {createContext,useCallback,useMemo,useState} from 'react';
import {useGoldenDiscardChanges} from '@/components/golden/GoldenPage';
type DraftScope={hasInvalidDateDraft:boolean;resetEpoch:number;updateInvalid:(id:string,invalid:boolean)=>void;canChangeSection:()=>Promise<boolean>};
export const P6FormDraftContext=createContext<DraftScope|null>(null);
/** Ephemeral field validity only. No field values, persistence, session or authority. */
export function useP6FormDraftScope(busy=false){
 const [invalidFields,setInvalidFields]=useState<Record<string,true>>({});
 const [resetEpoch,setResetEpoch]=useState(0);
 const {request,confirmation}=useGoldenDiscardChanges();
 const updateInvalid=useCallback((id:string,invalid:boolean)=>setInvalidFields(current=>{
  if(Boolean(current[id])===invalid)return current;
  const next={...current};if(invalid)next[id]=true;else delete next[id];return next;
 }),[]);
 const hasInvalidDateDraft=Object.keys(invalidFields).length>0;
 const canChangeSection=useCallback(async()=>{
  if(busy)return false;
  if(!hasInvalidDateDraft)return true;
  if(!await request())return false;
  setInvalidFields({});setResetEpoch(epoch=>epoch+1);return true;
 },[busy,hasInvalidDateDraft,request]);
 const context=useMemo(()=>({hasInvalidDateDraft,resetEpoch,updateInvalid,canChangeSection}),[hasInvalidDateDraft,resetEpoch,updateInvalid,canChangeSection]);
 return {hasInvalidDateDraft,context,confirmation};
}
