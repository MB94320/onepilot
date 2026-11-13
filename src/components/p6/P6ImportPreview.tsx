'use client';
import {useMemo,useRef,useState} from 'react';
import {ImportTemplateRegistry,previewImport,type ImportPreview} from '@/lib/business/importTemplates';
import {readImportFile,type ParsedImport} from '@/lib/business/importReader';
import {ConfirmableImportTemplates} from '@/lib/business/importConfirmation';
import {P6Accordion,P6Button} from './P6Primitives';
import {P6DataTable} from './P6DataTable';
import {P6SemanticBadge} from './P6BusinessBadge';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {formatP6Number} from '@/lib/p6-ui/formatters';

/** No write in the Golden catalogue. Tenant surfaces require explicit server validation and confirmation. */
type PreviewRow=ImportPreview['rows'][number];
export function P6ImportPreview({orgId,canConfirm=false,onConfirmed}:{orgId?:string;canConfirm?:boolean;onConfirmed?:()=>Promise<unknown>}){
 const [templateKey,setTemplateKey]=useState('ORGANIZATIONS'),[parsed,setParsed]=useState<ParsedImport|null>(null),[mapping,setMapping]=useState<Record<string,string>>({}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [validated,setValidated]=useState<{rowsTotal:number;rowsAccepted:number;rowsRejected:number}|null>(null),[reason,setReason]=useState(''),[result,setResult]=useState<{rowsAccepted:number}|null>(null);
 const [selectedFile,setSelectedFile]=useState<File|null>(null);
 const intent=useRef<string|null>(null);
 const request=useRef(0),fileInput=useRef<HTMLInputElement>(null);
 const template=ImportTemplateRegistry.find(t=>t.key===templateKey)!;
 const {preview,previewError}=useMemo(()=>{if(!parsed)return {preview:null,previewError:''};try{return {preview:previewImport(template,{...parsed,mapping},'LOCAL_PREVIEW_NO_WRITE'),previewError:''};}catch(e){return {preview:null,previewError:e instanceof Error?e.message:'Fichier non analysable.'};}},[template,parsed,mapping]);
 function cancel(){request.current++;setSelectedFile(null);setParsed(null);setMapping({});setError('');setBusy(false);setValidated(null);setResult(null);setReason('');intent.current=null;if(fileInput.current)fileInput.current.value='';}
 async function chooseFile(file:File){
  const token=++request.current;setSelectedFile(file);setBusy(true);setError('');setParsed(null);setMapping({});setValidated(null);setResult(null);setReason('');intent.current=null;
  try{const loaded=await readImportFile(new Uint8Array(await file.arrayBuffer()),file.name,template);if(token!==request.current)return;setParsed(loaded);setMapping(Object.fromEntries(loaded.headers.map(h=>[h,template.fields.some(f=>f.key===h)?h:''])));}catch(err){if(token===request.current)setError(err instanceof Error?err.message:'Lecture impossible. Choisissez un fichier CSV ou XLSX valide.');}finally{if(token===request.current)setBusy(false);}
 }
 const serverAvailable=Boolean(orgId&&canConfirm&&ConfirmableImportTemplates.includes(templateKey as typeof ConfirmableImportTemplates[number]));
 async function submit(phase:'validate'|'confirm'){
  const file=selectedFile;if(!serverAvailable||!file||!parsed)return;
  if(phase==='confirm'&&(!validated||!reason.trim()||!window.confirm(`Créer ${validated.rowsAccepted} objets dans l’organisation active ? Le lot est atomique et audité, sans fusion ni modification d’objet existant.`)))return;
  setBusy(true);setError('');
try{const form=new FormData();form.set('file',file);form.set('templateKey',templateKey);form.set('mapping',JSON.stringify(mapping));form.set('phase',phase);form.set('reason',reason.trim());if(phase==='confirm'){intent.current??=crypto.randomUUID();form.set('requestId',intent.current);}const response=await fetch(`/api/organizations/${encodeURIComponent(orgId!)}/business/import`,{method:'POST',body:form});const j=await response.json();if(!response.ok)throw Error(j.message);if(phase==='validate'){if(j.sourceHash!==parsed.sourceHash)throw Error('Le fichier a changé. Recommencez la validation.');setValidated(j.validation);}else{setResult(j.result);setValidated(null);await onConfirmed?.();}}catch(e){setError(e instanceof Error?e.message:'Import non confirmé.');}finally{setBusy(false);}
 }
 return <section aria-label={orgId?'Import · organisation active':'Prévisualisation d’import — catalogue local'} className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
  <h2 className="text-sm font-semibold">Import CSV / Excel{orgId?' · validation et confirmation':' · aperçu local'}</h2><p className="text-xs text-slate-600 dark:text-slate-300">{orgId?'Aperçu local, puis validation du fichier côté serveur avant votre confirmation. Création uniquement, sans fusion automatique. Maximum 100 lignes par lot confirmé ; le fichier n’est pas conservé.':'Le fichier reste dans votre navigateur. Lecture et mapping seulement ; aucune création métier, écriture serveur ou extraction PDF.'}</p>
  <ol aria-label="Étapes de l’import" className="flex flex-wrap gap-2 text-xs">{['Choisir le fichier','Associer les colonnes','Vérifier l’aperçu','Valider côté serveur','Confirmer l’import'].map((label,index)=><li key={label} aria-current={index===(result?4:validated?4:parsed?2:0)?'step':undefined}><P6SemanticBadge label={`${index+1}. ${label}`} tone={index===(result?4:validated?4:parsed?2:0)?'info':'neutral'}/></li>)}</ol>
<div className="grid min-w-0 gap-3 sm:grid-cols-2"><label className="block min-w-0 text-sm">Modèle<select className={goldenInputClassName} disabled={busy} value={templateKey} onChange={e=>{cancel();setTemplateKey(e.target.value);}}>{ImportTemplateRegistry.map(t=><option key={t.key} value={t.key}>{t.label}</option>)}</select></label><div aria-label="Choisir le fichier d’import" className="min-w-0 space-y-2 rounded-lg border border-dashed border-slate-300 p-3 dark:border-slate-600" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(!busy&&event.dataTransfer.files[0])void chooseFile(event.dataTransfer.files[0]);}}><input ref={fileInput} aria-label="Fichier CSV / XLSX" type="file" accept=".csv,.xlsx" disabled={busy} className="sr-only" onChange={event=>{const file=event.target.files?.[0];if(file)void chooseFile(file);}}/><P6Button disabled={busy} onClick={()=>fileInput.current?.click()}>Choisir un fichier CSV / XLSX</P6Button><p className="break-words text-xs text-slate-500 dark:text-slate-400">{selectedFile?`${selectedFile.name} · ${formatP6Number(selectedFile.size/1024,{precision:1})} Ko`:'ou déposer le fichier ici · aucune écriture à cette étape'}</p></div></div>
  {busy&&<p role="status" className="text-xs">Traitement du fichier en cours…</p>}
  {(error||previewError)&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error||previewError}</p>}
  {parsed&&<><P6Accordion title="Associer les colonnes" defaultOpen><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{parsed.headers.map(h=><label key={h} className="block min-w-0 text-xs">{h}<select aria-label={`Mapping — ${h}`} disabled={busy} value={mapping[h]??''} onChange={e=>{setMapping({...mapping,[h]:e.target.value});setValidated(null);setResult(null);intent.current=null;}} className={goldenInputClassName}><option value="">Non mappé — à revoir</option>{template.fields.map(f=><option key={f.key} value={f.key}>{f.label}{f.computed?' (recalcul serveur)':''}</option>)}</select></label>)}</div></P6Accordion>
   <p className="break-all text-xs">{parsed.sourceReference}</p>
   {preview?.errors.map((message,i)=><p key={i} role="alert" className="text-xs text-rose-700 dark:text-rose-300">{message}</p>)}
   {preview&&<P6DataTable label="Aperçu des valeurs importées" rows={preview.rows.map(r=>({...r,id:String(r.row)}))} columns={[{key:'row',label:'Ligne source',value:r=>r.row},...parsed.headers.map((h,i)=>({key:`cell-${i}`,label:h,value:(r:PreviewRow)=>r.cells[i]?.value??'',render:(r:PreviewRow)=><div className="space-y-1"><span>{r.cells[i]?.value??''}</span><P6SemanticBadge tone={r.cells[i]?.state==='INVALID'?'danger':r.cells[i]?.state==='CONFIRMED'?'success':'warning'} label={r.cells[i]?.state==='CONFIRMED'?'Valide':r.cells[i]?.state==='INVALID'?'Invalide':r.cells[i]?.state==='UNMAPPED'?'Non mappé':'À revoir'}/>{r.cells[i]?.error&&<p className="text-xs">{r.cells[i].error}</p>}</div>}))]}/>} 
   <p role="status" className="text-xs">{preview?.readyForConfirmation?'Structure locale valide.':'Données et références à valider avant confirmation.'} {serverAvailable?'Les références et conflits doivent être vérifiés côté serveur avant confirmation.':'Ce modèle est limité à l’aperçu sur cette surface. Aucune écriture disponible.'}</p>
  </>}
  {serverAvailable&&parsed&&!result&&<div className="space-y-3"><P6Button loading={busy} disabled={busy||Boolean(previewError)||!preview?.rows.length||Boolean(preview?.errors.length)||preview?.rows.some(r=>r.cells.some(c=>['INVALID','UNMAPPED'].includes(c.state)))} onClick={()=>void submit('validate')}>Valider côté serveur</P6Button>{validated&&<><p role="status" className="text-sm">{validated.rowsAccepted} lignes validées · aucune écriture effectuée.</p><label className="block text-sm">Motif <span className="text-rose-600 dark:text-rose-400">*</span><input required className={goldenInputClassName} disabled={busy} value={reason} onChange={e=>{setReason(e.target.value);intent.current=null;}}/></label><P6Button variant="primary" loading={busy} disabled={busy||!reason.trim()} onClick={()=>void submit('confirm')}>Confirmer l’import</P6Button></>}</div>}
  {result&&<p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">Import confirmé : {result.rowsAccepted} objets créés. La trace serveur apparaît dans l’historique des imports, y compris après rechargement.</p>}
  <P6Button variant="ghost" disabled={busy||(!parsed&&!error)} onClick={cancel}>Annuler l’aperçu</P6Button>
 </section>;
}
