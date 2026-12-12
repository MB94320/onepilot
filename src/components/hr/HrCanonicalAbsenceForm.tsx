'use client';
import {ResourceFormShell} from './ResourceFormShell';
import {P6DateInput} from '@/components/p6/P6DateInput';
import {previewAbsence,readAbsenceHistory,saveAbsence,type AbsenceReadSource} from '@/lib/hr/resourceAbsenceAccess';
import {resourceAbsenceBalanceAvailable,resourceEligibleAbsenceBalances} from '@/lib/hr/resourceAbsencePresentation';
import {useState} from 'react';import {useQuery} from '@tanstack/react-query';
import {P6Button,P6SemanticBadge} from '@/components/p6/P6Primitives';import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
import {createClient} from '@/lib/supabase/client';import {useResourceCapabilities} from './ResourceCapabilities';
import {hrInputClassName,hrSelectClassName} from './HrReferenceUi';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {getHrAbsenceCopy,hrAbsenceAmount,hrAbsenceDate,hrAbsenceSaveError,hrAbsenceStatusLabel,hrAbsenceText,hrAbsenceTypeLabel,hrAbsenceUnitLabel} from './HrAbsenceCopy';
import type {GoldenColumn} from '@/components/golden/GoldenTable';
type Row=Record<string,unknown>&{id:string};
const db=createClient();
export default function HrCanonicalAbsenceForm({organizationId,source,account,employees,types,balances,request,onClose,onSaved,consultation=false}:{organizationId:string;source:AbsenceReadSource;account?:string;employees:Row[];types:Row[];balances:Row[];request:Row|null;onClose:()=>void;onSaved:()=>void|Promise<void>;consultation?:boolean}){
 const language=useP6SelectorLanguage(),copy=getHrAbsenceCopy(language),cap=useResourceCapabilities(),[id]=useState(request?.id??crypto.randomUUID());
 const [employee,setEmployee]=useState(String(request?.employee_id??'')),[kind,setKind]=useState(String(request?.absence_type_id??'')),[manager,setManager]=useState(String(request?.manager_employee_id??'')),[balance,setBalance]=useState(String(request?.balance_id??''));
 const [from,setFrom]=useState(String(request?.start_date??'')),[to,setTo]=useState(String(request?.end_date??'')),[first,setFirst]=useState(String(request?.start_period??'full_day')),[last,setLast]=useState(String(request?.end_period??'full_day'));
 const [reason,setReason]=useState(String(request?.reason??'')),[comment,setComment]=useState(String(request?.employee_comment??'')),[document,setDocument]=useState(String(request?.document_url??'')),[documentName,setDocumentName]=useState(String(request?.document_name??''));
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[pendingMode,setPendingMode]=useState<string|null>(null);
 const readonly=consultation||(source==='governed'?!employees.some(row=>row.can_prepare===true):!cap.canWrite)||!!request&&(request.status!=='draft'||Boolean(request.is_archived)),select=hrSelectClassName+' w-full',input=hrInputClassName+' w-full';
 const selectedType=types.find(t=>t.id===kind),hour=selectedType?.unit==='hour',validPeriod=!!employee&&!!from&&!!to&&to>=from;
 const eligibleBalances=resourceEligibleAbsenceBalances(balances,{employee,kind,from,to});
 const balanceApplies=eligibleBalances.some(row=>row.id===balance);
 const effectiveBalance=balanceApplies?balance:"";
 const preview=useQuery({queryKey:['rh-absence-preview',organizationId,source,account,employee,from,to,first,last,language],enabled:validPeriod&&!readonly,queryFn:async()=>{const result=await previewAbsence(db,source,{organizationId,employee,from,to,first,last});if(result.error)throw Error(hrAbsenceSaveError(result.error.message,language));return result.data;},retry:false});
 const audit=useQuery({queryKey:['rh-absence-audit',organizationId,id,source,account,language],enabled:!!request,queryFn:async()=>{try{return await readAbsenceHistory(db,source,organizationId,id);}catch{throw Error(copy.form.historyUnavailable);}}});
 const measured=readonly?request:preview.data,details=measured?.calculation_details as Record<string,unknown>|undefined;
 const amount=readonly?request?.requested_amount:hour?details?.hours:measured?.requested_amount;
 const amountUnit=hrAbsenceUnitLabel(readonly?request?.absence_unit:selectedType?.unit,language);
 const documentRequired = selectedType?.requires_document===true&&!document.trim();
 const submissionDocumentIssue = documentRequired ? copy.form.documentRequired : undefined;
 async function save(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(readonly||busy)return;
  const mode=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')??'draft';
  if(!employee||!kind||!validPeriod||preview.isFetching||preview.error||!preview.data||typeof amount!=='number'||amount<=0){setError(copy.form.invalidCanonicalAmount);return;}
  if(mode==='submitted'&&submissionDocumentIssue){setError(submissionDocumentIssue);return;}
  setPendingMode(mode);setBusy(true);setError('');try{const result=await saveAbsence(db,source,organizationId,id,request?.updated_at??null,{employee_id:employee,absence_type_id:kind,balance_id:effectiveBalance||null,manager_employee_id:manager||null,start_date:from,end_date:to,start_period:first,end_period:last,reason:reason.trim()||null,employee_comment:comment.trim()||null,document_url:document.trim()||null,document_name:documentName.trim()||null,status:mode});if(result.error){setError(hrAbsenceSaveError(result.error.message,language));return;}await onSaved();onClose();}catch{setError(copy.form.saveRetry);}finally{setBusy(false);setPendingMode(null);}
 }
 const snapshot=JSON.stringify({employee,kind,manager,balance,from,to,first,last,reason,comment,document,documentName});
 const [initialSnapshot]=useState(snapshot);
 const canSave=!readonly&&!!employee&&!!kind&&validPeriod&&!preview.isFetching&&!preview.error&&!!preview.data&&typeof amount==='number'&&amount>0;
 const disabledReason=!employee||!kind?copy.form.chooseResourceType:!validPeriod?copy.form.validPeriod:preview.isFetching?copy.form.calculatingAmount:preview.error?preview.error.message:copy.form.positiveAmount;
 const periodOptions=<><option value="full_day">{copy.form.fullDay}</option><option value="morning">{copy.form.morning}</option><option value="afternoon">{copy.form.afternoon}</option></>;
 const auditLabels=copy.audit as Readonly<Record<string,string>>;
 const auditColumns: GoldenColumn<Row>[] = [
  {key:'date',label:copy.form.date,value:row=>typeof row.created_at==='string'?row.created_at:null,displayValue:row=>hrAbsenceDate(row.created_at,language,true)},
  {key:'action',label:copy.form.action,value:row=>Object.hasOwn(auditLabels,String(row.action))?auditLabels[String(row.action)]:hrAbsenceText(row.action,language)},
  {key:'before',label:copy.form.before,value:row=>hrAbsenceStatusLabel(row.previous_status,language)},
  {key:'after',label:copy.form.after,value:row=>hrAbsenceStatusLabel(row.next_status,language)},
  {key:'actor',label:copy.form.actor,value:row=>hrAbsenceText(source==='governed'?copy.governedActor:row.actor_user_id,language)},
 ];
 return <ResourceFormShell title={request?copy.form.titleEdit:copy.form.titleNew} description={copy.form.description} afterForm={request&&<div className="mt-5">{audit.error?<p role="alert">{audit.error.message}</p>:<P6DataTable<Row> label={copy.form.history} rows={audit.data??[]} contextKey="rh-absence-history" canCopy={false} canExport={false} loading={audit.isPending} legend={copy.form.historyLegend} columns={auditColumns}/>}</div>} onClose={onClose} onSubmit={save} dirty={snapshot!==initialSnapshot} busy={busy} valid={canSave} disabledReason={disabledReason} readOnly={readonly} submitLabel={copy.form.send} submitValue="submitted" primaryDisabledReason={submissionDocumentIssue} primaryLoading={busy&&pendingMode==='submitted'} secondaryActions={(formId,submission)=><P6Button type="submit" form={formId} value="draft" loading={busy&&pendingMode==='draft'} disabled={submission.disabled} disabledReason={submission.disabledReason}>{copy.form.saveDraft}</P6Button>}>
  {readonly&&<p className="mb-4 text-sm">{copy.form.readOnly}</p>}
  <div className="space-y-5">{error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
   <fieldset disabled={readonly||busy} className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-sm font-semibold">{copy.form.resourcePeriod}</legend>
    <label className="text-sm">{copy.form.resource}<select aria-label={copy.form.resourceAria} required value={employee} disabled={!!request} onChange={e=>{setEmployee(e.target.value);setBalance('');}} className={select}><option value="">{copy.form.select}</option>{employees.map(p=><option key={p.id} value={p.id}>{hrAbsenceText(p.full_name??p.employee_number,language)}</option>)}</select></label>
    <label className="text-sm">{copy.form.type}<select aria-label={copy.form.typeAria} required value={kind} onChange={e=>{setKind(e.target.value);setBalance('');}} className={select}><option value="">{copy.form.select}</option>{types.filter(t=>t.is_active||t.id===kind).map(t=><option key={t.id} value={t.id}>{hrAbsenceTypeLabel(t.name,language)} · {t.unit==='hour'?copy.units.hoursInline:t.unit==='day'?copy.units.daysInline:copy.units.unknown}</option>)}</select></label>
    <label className="text-sm">{copy.form.from}<P6DateInput aria-label={copy.form.fromAria} required value={from} onValueChange={value=>setFrom(value)} className={input}/></label><label className="text-sm">{copy.form.to}<P6DateInput aria-label={copy.form.toAria} required value={to} onValueChange={value=>setTo(value)} className={input}/></label>
    <label className="text-sm">{copy.form.startPeriod}<select aria-label={copy.form.startPeriodAria} value={first} onChange={e=>setFirst(e.target.value)} className={select}>{periodOptions}</select></label><label className="text-sm">{copy.form.endPeriod}<select aria-label={copy.form.endPeriodAria} value={last} onChange={e=>setLast(e.target.value)} className={select}>{periodOptions}</select></label>
    <label className="text-sm">{copy.form.manager}<select aria-label={copy.form.managerAria} value={manager} onChange={e=>setManager(e.target.value)} className={select}><option value="">{copy.notProvided}</option>{employees.filter(p=>p.id!==employee).map(p=><option key={p.id} value={p.id}>{hrAbsenceText(p.full_name??p.employee_number,language)}</option>)}</select></label>
    <label className="text-sm">{copy.form.balance}<select aria-label={copy.form.balanceAria} value={readonly?balance:effectiveBalance} onChange={e=>setBalance(e.target.value)} className={select}><option value="">{copy.form.noBalance}</option>{readonly&&balance&&!balanceApplies&&<option value={balance}>{copy.form.historicalBalance}</option>}{eligibleBalances.map(b=><option key={b.id} value={b.id}>{hrAbsenceDate(b.period_start,language)} → {hrAbsenceDate(b.period_end,language)} · {copy.balancesTable.available} {hrAbsenceAmount(resourceAbsenceBalanceAvailable(b),language)}</option>)}</select>{!readonly&&balance&&!balanceApplies&&<span className="mt-1 block text-xs text-amber-800 dark:text-amber-300">{copy.form.balanceOutside}</span>}</label>
   </fieldset>
   <div role="status" className="rounded-lg border p-3 text-sm">{preview.isFetching?copy.form.calculating:preview.error?preview.error.message:amount===null||amount===undefined?copy.form.unavailable:`${hrAbsenceAmount(amount,language)} · ${amountUnit}${readonly?'':` · ${copy.form.calculated}`}`}</div>
   <fieldset disabled={readonly||busy} className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 text-sm font-semibold">{copy.form.requestContext}</legend><label className="text-sm">{copy.form.reason}<textarea aria-label={copy.form.reasonAria} className={input} value={reason} onChange={e=>setReason(e.target.value)}/></label><label className="text-sm">{copy.form.comment}<textarea aria-label={copy.form.commentAria} className={input} value={comment} onChange={e=>setComment(e.target.value)}/></label><label className="text-sm">{copy.form.documentReference}<input aria-label={copy.form.documentReferenceAria} className={input} value={document} onChange={e=>setDocument(e.target.value)}/></label><label className="text-sm">{copy.form.documentName}<input aria-label={copy.form.documentNameAria} className={input} value={documentName} onChange={e=>setDocumentName(e.target.value)}/></label></fieldset>
   {!readonly&&submissionDocumentIssue&&<p className="text-sm" role="note">{submissionDocumentIssue}</p>}
   {consultation&&request?.status==='rejected'&&<dl className="grid gap-3 rounded-lg border p-3 text-sm sm:grid-cols-2">
    <div><dt className="font-semibold">{copy.decision.rejectionReason}</dt><dd className="whitespace-pre-wrap break-words">{hrAbsenceText(request.hr_comment,language)}</dd></div>
    <div><dt className="font-semibold">{copy.decision.rejectedAt}</dt><dd>{hrAbsenceDate(request.rejected_at,language,true)}</dd></div>
   </dl>}
   {request&&<div className="flex flex-wrap gap-2"><P6SemanticBadge label={`${copy.form.managerValidation} : ${request.manager_reviewed_at?copy.form.recorded:copy.form.notRecorded}`}/><P6SemanticBadge label={`${copy.form.finalApproval} : ${request.approved_at?copy.form.recorded:copy.form.notRecorded}`}/></div>}
  </div>
 </ResourceFormShell>;
}
