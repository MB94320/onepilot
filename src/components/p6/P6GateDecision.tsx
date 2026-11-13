'use client';
import {useState} from 'react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6Button} from './P6Primitives';
import {authorizeGateDecision,gateDecisionLabel,inspectGateDraft,type GateAnswer,type GateCriterion,type GatePolicy} from '@/lib/business/gates';

/** A decision uses the saved checklist; unsaved edits cannot silently approve a review. */
export function P6GateDecision({criteria,answers,policy,onDecide,gateKind}:{criteria:GateCriterion[];answers:GateAnswer[];policy:GatePolicy;gateKind?:string;onDecide:(decision:'GO'|'CONDITIONAL_GO'|'NO_GO',reason:string,override:boolean)=>Promise<void>}){
 const [reason,setReason]=useState('');const [override,setOverride]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 const {evaluation,error:configurationError}=inspectGateDraft(criteria,answers,policy);
 const errors:Record<string,string>={GATE_INCOMPLETE:'Enregistrez une checklist complète avant de décider.',CRITICAL_BLOCKER:'Un critère critique bloque cette approbation.',OVERRIDE_REQUIRED:'Cette décision diffère de la recommandation : une dérogation autorisée et motivée est nécessaire.',WAIVER_NOT_ALLOWED:'Ce modèle de revue ne permet pas de dérogation.',REASON_REQUIRED:'Renseignez le motif de décision.'};
 return <section className="mt-4 space-y-3" aria-label="Décision de revue">
  <p className="text-xs text-slate-600 dark:text-slate-300">La décision porte sur la checklist enregistrée. Enregistrez vos corrections avant de l’approuver.</p>
  <label className="block text-sm">Motif décision <span className="text-rose-600 dark:text-rose-400">*</span><input required value={reason} onChange={e=>{setReason(e.target.value);setError('');}} className={goldenInputClassName+' mt-1'}/><span className="text-xs text-slate-500 dark:text-slate-400">Obligatoire et conservé dans l’audit.</span></label>
  {policy.allowWaiver&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={override} disabled={busy} onChange={e=>{setOverride(e.target.checked);setError('');}} className="mt-1 accent-blue-600"/><span>Demander une dérogation explicite<span className="block text-xs text-slate-600 dark:text-slate-300">Autorisé par ce modèle. Expliquez la décision et ses risques dans le motif ; la dérogation est auditée.</span></span></label>}
  <div className="flex flex-wrap gap-2">{(['GO','CONDITIONAL_GO','NO_GO'] as const).map(decision=><P6Button key={decision} disabled={busy||!reason.trim()||!evaluation||Boolean(evaluation.missing.length)} onClick={async()=>{
   if(!evaluation)return;setBusy(true);setError('');try{authorizeGateDecision(evaluation,decision,reason,true,override);await onDecide(decision,reason.trim(),override);}catch(e){const message=e instanceof Error?e.message:'Décision impossible.';setError(errors[message]??message);}finally{setBusy(false);}
  }}>{gateDecisionLabel(gateKind,decision)}</P6Button>)}</div>
  {Boolean(configurationError||evaluation?.missing.length)&&<p role="status" className="text-sm text-amber-700 dark:text-amber-300">{configurationError??'Enregistrez tous les critères obligatoires et leurs preuves avant de décider.'}</p>}
  {error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
 </section>;
}
