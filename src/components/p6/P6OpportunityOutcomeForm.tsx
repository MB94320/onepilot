'use client';
import {useState} from 'react';
import {P6BusinessForm} from './P6BusinessForm';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
export function P6OpportunityOutcomeForm({onSave,onCancel}:{onSave:(payload:Record<string,unknown>,reason:string)=>Promise<void>;onCancel:()=>void}){
 const [outcome,setOutcome]=useState(''),[reason,setReason]=useState('');
 const [details,setDetails]=useState<Record<string,string>>({});
 const unsuccessful=outcome==='lost'||outcome==='abandoned';
 return <P6BusinessForm dirty={Boolean(outcome||reason||Object.values(details).some(Boolean))} valid={Boolean(reason.trim())&&['won','lost','abandoned'].includes(outcome)&&(!unsuccessful||Boolean(details.lossReason?.trim()))} onCancel={onCancel} onSave={()=>onSave({outcome,outcomeDetails:details},reason)}>
  <p className="text-sm">L’issue commerciale est distincte de l’étape du workflow et du statut administratif. Le dossier économique approuvé reste inchangé. Le droit APPROVE est requis ; « Gagnée » exige l’accord client identifiable sur l’offre et sa PTF. Un engagement accepté ne peut pas être déclaré perdu ou abandonné.</p>
  <label className="block text-sm">Issue commerciale *<select required className={goldenInputClassName} value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="">Sélectionner une issue</option><option value="won">Gagnée</option><option value="lost">Perdue</option><option value="abandoned">Abandonnée</option></select></label>
  {unsuccessful&&<><label className="block text-sm">Motif de perte ou d’abandon *<select required className={goldenInputClassName} value={details.lossReason??''} onChange={e=>setDetails({...details,lossReason:e.target.value})}><option value="">Sélectionner un motif</option>{[['price','Prix'],['solution','Solution'],['delay','Délai'],['relationship','Relation'],['no_decision','Absence de décision'],['internal_abandonment','Abandon interne'],['other','Autre motif explicité']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>{[['competitor','Concurrent, si connu'],['clientFeedback','Retour client'],['priceGap','Écart de prix'],['delayGap','Écart de délai'],['solutionGap','Écart de solution']].map(([key,label])=><label key={key} className="block text-sm">{label}<input className={goldenInputClassName} value={details[key]??''} onChange={e=>setDetails({...details,[key]:e.target.value})}/></label>)}</>}
  <label className="block text-sm">Commentaire<input className={goldenInputClassName} value={details.comment??''} onChange={e=>setDetails({...details,comment:e.target.value})}/></label>
  <label className="block text-sm">Motif de la décision *<input required className={goldenInputClassName} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 </P6BusinessForm>;
}
