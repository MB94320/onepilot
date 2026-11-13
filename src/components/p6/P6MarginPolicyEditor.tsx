'use client';
import {useState} from 'react';
import {marginTone,type MarginPolicy} from '@/lib/business/costing';
import {P6BusinessForm} from './P6BusinessForm';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Accordion} from './P6Primitives';
export function P6MarginPolicyEditor({policy,command,onDone}:{policy:MarginPolicy;command:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;onDone:()=>Promise<void>}){
 const [green,setGreen]=useState(String(policy.greenFrom)),[amber,setAmber]=useState(String(policy.amberFrom)),[reason,setReason]=useState('');
 let valid=false;try{marginTone(0,{version:policy.version+1,greenFrom:Number(green),amberFrom:Number(amber)});valid=Boolean(green.trim()&&amber.trim()&&reason.trim()&&/^\d{1,3}(\.\d{1,2})?$/.test(green)&&/^\d{1,3}(\.\d{1,2})?$/.test(amber));}catch{}
 const cls=goldenInputClassName+' mt-1';
 return <P6Accordion title={`Gouvernance de la marge · politique V${policy.version}`}><p className="my-3 text-xs">Réservé à l’administration autorisée. Toute modification crée une version auditée. Les chiffrages existants conservent leurs seuils ; seuls les nouveaux utilisent la nouvelle politique.</p><P6BusinessForm dirty={green!==String(policy.greenFrom)||amber!==String(policy.amberFrom)} valid={valid} onCancel={()=>{setGreen(String(policy.greenFrom));setAmber(String(policy.amberFrom));setReason('');}} onSave={async()=>{await command('CONFIGURE_MARGIN_POLICY',null,{greenFrom:Number(green),amberFrom:Number(amber)},reason);await onDone();setReason('');}}><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Vert à partir de (%) <span className="text-rose-600">*</span><input required className={cls} inputMode="decimal" value={green} onChange={e=>setGreen(e.target.value)}/></label><label className="text-sm">Ambre à partir de (%) <span className="text-rose-600">*</span><input required className={cls} inputMode="decimal" value={amber} onChange={e=>setAmber(e.target.value)}/></label></div><label className="block text-sm">Motif <span className="text-rose-600">*</span><input required className={cls} value={reason} onChange={e=>setReason(e.target.value)}/></label></P6BusinessForm></P6Accordion>;
}
