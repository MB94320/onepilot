'use client';
import {useRef,useState} from 'react';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import ProjectVisualActions from '@/components/projects/ProjectVisualActions';
import DataExportMenu from '@/components/ui/DataExportMenu';
import {GoldenTable,type GoldenColumn} from '@/components/golden/GoldenTable';
import {gateRecommendationLabel,inspectGateDraft,type GateAnswer,type GateCriterion,type GatePolicy} from '@/lib/business/gates';
import {FormulaRegistry} from '@/lib/business/formula';
import {P6TableToolbar} from './P6TableToolbar';
import {P6Button,P6EmptyState} from './P6Primitives';
import {P6SemanticBadge} from './P6BusinessBadge';
import {P6FullscreenSurface} from './P6FullscreenSurface';
import {P6Formula} from './P6Formula';

type DraftAnswer=Omit<GateAnswer,'result'>&{result?:GateAnswer['result']};
const inputClass=goldenInputClassName;
export function P6GateReview({title,criteria,answers,policy,onSave,readOnly=false,gateKind}:{title:string;criteria:GateCriterion[];answers:GateAnswer[];policy:GatePolicy;gateKind?:string;onSave?:(answers:GateAnswer[])=>Promise<void>;readOnly?:boolean}) {
 const surfaceRef=useRef<HTMLElement>(null);
 const [draft,setDraft]=useState<DraftAnswer[]>(answers);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const evaluatedAnswers=draft.filter((a):a is GateAnswer=>a.result!==undefined);
 const {evaluation,error:configurationError}=inspectGateDraft(criteria,evaluatedAnswers,policy);
 const answerMap=new Map(draft.map(answer=>[answer.key,answer]));
 const rows=criteria.map(c=>({...c,id:c.key,answer:answerMap.get(c.key)}));
 function update(key:string,patch:Partial<DraftAnswer>){
  // Typing a comment/proof must never silently select KO.
  setDraft(current=>current.some(a=>a.key===key)?current.map(a=>a.key===key?{...a,...patch}:a):[...current,{key,...patch}]);
 }
 const columns:GoldenColumn<typeof rows[number]>[]=[
  {key:'criterion',label:'Critère',value:r=>r.label,render:r=><div className="max-w-60 whitespace-normal font-semibold">{r.label}{r.mandatory&&<span className="text-rose-600 dark:text-rose-400"> *</span>}{r.critical&&<span className="mt-1 block text-xs font-normal">Critique</span>}</div>},
  {key:'expected',label:'Attendu',value:r=>`${r.category} · poids ${r.weight} %`,render:r=><div className="max-w-48 whitespace-normal">{r.category}<span className="mt-1 block text-xs">Poids {r.weight} %{r.evidenceRequired?' · Preuve pour OK':''}</span></div>,sticky:false},
  {key:'result',label:'Résultat',value:r=>r.answer?.result??'Non évalué',render:r=><div className="space-y-1"><P6SemanticBadge label={r.answer?.result==='NA'?'N/A':r.answer?.result??'Non évalué'} tone={r.answer?.result==='OK'?'success':r.answer?.result==='KO'?'danger':'neutral'}/><select disabled={readOnly||busy} aria-label={`Résultat — ${r.label}`} value={r.answer?.result??''} onChange={e=>update(r.key,{result:e.target.value as GateAnswer['result']})} className={inputClass}><option value="" disabled>Non évalué</option><option value="OK">OK</option><option value="KO">KO</option><option value="NA">N/A — Non applicable</option></select></div>,sticky:false},
  {key:'comment',label:'Commentaire / preuve',value:r=>[r.answer?.comment,r.answer?.evidence].filter(Boolean).join(' · '),render:r=><div className="min-w-60 space-y-1"><label className="block text-xs">Commentaire<input disabled={readOnly||busy} aria-label={`Commentaire — ${r.label}`} value={r.answer?.comment??''} onChange={e=>update(r.key,{comment:e.target.value})} className={inputClass}/></label><label className="block text-xs">Référence de preuve{r.evidenceRequired&&r.answer?.result==='OK'&&<span className="text-rose-600 dark:text-rose-400"> *</span>}<input disabled={readOnly||busy} aria-label={`Preuve — ${r.label}`} value={r.answer?.evidence??''} onChange={e=>update(r.key,{evidence:e.target.value})} className={inputClass}/></label></div>,sticky:false},
 ];
 const exportColumns=[...columns.slice(0,3),{key:'comment',label:'Commentaire',value:(r:typeof rows[number])=>r.answer?.comment??''},{key:'evidence',label:'Référence de preuve',value:(r:typeof rows[number])=>r.answer?.evidence??''}];
 return <P6FullscreenSurface surfaceRef={surfaceRef} aria-label={title} className="p6-gate-review rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
  {evaluation&&<section aria-label="Synthèse Gate" className="mb-3 shrink-0 space-y-2" role="status"><div className="flex flex-wrap items-center gap-3"><P6SemanticBadge label={gateRecommendationLabel(gateKind,evaluation.recommendation)} tone={evaluation.blockers.length||evaluation.recommendation==='NO_GO_RECOMMENDED'?'danger':evaluation.recommendation==='GO_RECOMMENDED'?'success':evaluation.recommendation==='CONDITIONAL_GO'?'warning':'neutral'}/><span>{evaluation.score===null?'Score non disponible':`${evaluation.score} %`} · {evaluation.completed}/{evaluation.total} critères · {evaluation.blockers.length} KO critique(s) dans la checklist</span></div><P6Formula formula={FormulaRegistry.GateScore} label="Score"/><p className="text-xs text-slate-600 dark:text-slate-300">N/A est neutre et exclu du poids applicable. Un KO critique reste bloquant ; la recommandation ne vaut pas décision approuvée.</p>{gateKind==='CLOSURE'&&<p className="text-xs text-slate-600 dark:text-slate-300">Ce compteur décrit uniquement la checklist historisée. Les réserves des registres Exigences / Actions / NC et la validation du RETEX sont contrôlées séparément côté serveur. Zéro KO critique dans cette checklist ne signifie pas que la clôture est autorisée.</p>}</section>}
  <P6TableToolbar title={title} summary={`${evaluation?.completed??0}/${criteria.length} critères`} actions={<><ProjectVisualActions targetRef={surfaceRef} label={title} fileName="p6-gate-review" betweenActions={<DataExportMenu data={rows} columns={exportColumns} fileName="p6-gate-review" sheetName="Checklist" disabled={!rows.length}/>}/></>}/>
  {configurationError&&<p role="alert" className="my-3 text-sm text-rose-700 dark:text-rose-300">{configurationError}</p>}
  {!criteria.length?<P6EmptyState title="Checklist absente" description="Sélectionnez un template versionné avant de démarrer la revue."/>:<div data-p6-gate-body><GoldenTable label={title} rows={rows} columns={columns} stickyActions={false} allowSortReset/></div>}
  {error&&<p role="alert" className="mt-3 shrink-0 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
  {onSave&&!readOnly&&Boolean(criteria.length)&&<footer className="mt-3 shrink-0"><P6Button loading={busy} disabled={!evaluation} onClick={async()=>{setBusy(true);setError('');try{await onSave(evaluatedAnswers);}catch(e){setError(e instanceof Error?e.message:'Enregistrement impossible.');}finally{setBusy(false);}}}>Enregistrer la checklist</P6Button></footer>}
 </P6FullscreenSurface>;
}
