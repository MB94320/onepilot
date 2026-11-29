'use client';

import {useRef} from 'react';
import {useRouter} from 'next/navigation';
import {GoldenTable, type GoldenColumn} from '@/components/golden/GoldenTable';
import {gateDecisionLabel, inspectGateDraft, type GateAnswer, type GateCriterion} from '@/lib/business/gates';
import {P6GateDecision} from './P6GateDecision';
import {P6CoverageNotice,P6PageHeader} from './P6Primitives';
import {P6SemanticBadge} from './P6BusinessBadge';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

type AssignedReview = {
 id:string;
 kind:'LAUNCH';
 criteria:GateCriterion[];
 answers:GateAnswer[];
 decision:'GO'|'CONDITIONAL_GO'|'NO_GO'|null;
 goThreshold:number;
 conditionalThreshold:number;
 allowWaiver:boolean;
 canApprove:boolean;
};

type Props = {orgId:string} & ({review:AssignedReview}|{failure:'denied'|'unavailable'});

export function P6AssignedLaunchReview(props:Props) {
 const english=useP6SelectorLanguage()==='EN';
 const router=useRouter();
 const pending=useRef<{payload:string; requestId:string}|null>(null);
 const text=(fr:string,en:string)=>english?en:fr;
 const title=text('Revue de lancement assignée','Assigned launch review');
 if ('failure' in props) return <>
  <P6PageHeader title={title}/>
  <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">
   {props.failure==='denied'
    ?text('Cette revue ne vous est pas accessible.','You do not have access to this review.')
    :text('La revue est indisponible. Actualisez la page pour réessayer.','The review is unavailable. Refresh to try again.')}
  </p>
 </>;

 const {orgId,review}=props;
 const answers=new Map(review.answers.map(answer=>[answer.key,answer]));
 const rows=review.criteria.map(criterion=>({...criterion,id:criterion.key,answer:answers.get(criterion.key)}));
 const columns:GoldenColumn<(typeof rows)[number]>[]=[
  {key:'criterion',label:text('Critère','Criterion'), value:row=>row.label},
  {key:'result',label:text('Résultat','Result'),value:row=>row.answer?.result??text('À renseigner','Pending evidence')},
  {key:'evidence',label:text('Commentaire et preuve','Comment and evidence'),value:row=>[row.answer?.comment,row.answer?.evidence].filter(Boolean).join(' · ')},
 ];
 const policy={go:review.goThreshold,conditional:review.conditionalThreshold,allowWaiver:review.allowWaiver};
 const {evaluation,error}=inspectGateDraft(review.criteria,review.answers,policy);
 const decisionLabel=review.decision==='CONDITIONAL_GO'&&english?'Conditional GO':gateDecisionLabel(review.kind,review.decision??'');
 return <>
  <P6PageHeader title={title} description={text('Décidez à partir de la checklist enregistrée.','Decide using the saved checklist.')}/>
  {error&&<P6CoverageNotice tone="warning" title={text('Checklist indisponible','Checklist unavailable')}>
   {text('Les réponses ne peuvent pas être évaluées.','The saved answers could not be evaluated.')}
  </P6CoverageNotice>}
  {evaluation&&evaluation.missing.length>0&&<P6CoverageNotice tone="warning" title={text('Revue incomplète','Incomplete review')}>
   {text(
    `${evaluation.completed} critères renseignés sur ${evaluation.total}. Complétez les preuves avant décision.`,
    `${evaluation.completed} of ${evaluation.total} criteria answered. Complete the evidence before making a decision.`,
   )}
  </P6CoverageNotice>}
  <GoldenTable label={title} rows={rows} columns={columns} stickyActions={false}/>
  {review.decision&&<p className="mt-4" role="status"><P6SemanticBadge label={decisionLabel}/></p>}
  {!review.decision&&review.canApprove&&<P6GateDecision criteria={review.criteria} answers={review.answers} policy={policy} gateKind={review.kind} english={english} onDecide={async(decision,reason,override)=>{
   const payload=JSON.stringify({decision,override,reason});
   if(pending.current?.payload!==payload)pending.current={payload,requestId:crypto.randomUUID()};
   const response=await fetch('/api/organizations/'+encodeURIComponent(orgId)+'/business',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({operation:'DECIDE_GATE',requestId:pending.current.requestId,targetId:review.id,payload:{decision,override},reason}),
   }).catch(()=>null);
   const result=await response?.json().catch(()=>null);
   if(response?.status===403||result?.error==='SEGREGATION_DENIED')throw Error(text('Vous ne pouvez plus décider sur cette revue.','You can no longer decide on this review.'));
   if(!response?.ok||result?.ok!==true||result.result?.id!==review.id)throw Error(text('La décision n’a pas pu être confirmée.','The decision could not be confirmed.'));
   router.refresh();
  }}/>}
 </>;
}
