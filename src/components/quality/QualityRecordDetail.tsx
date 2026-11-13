'use client';
import type {ReactNode} from 'react';
import {QualityCauseTree} from './QualityCauseTree';
import {P6Drawer,P6Button,P6PropertyGrid,P6SectionCard,P6Accordion,P6SemanticBadge} from '@/components/p6/P6Primitives';
import {P6DataTable} from '@/components/p6/P6DataTable';
import {P6GovernedBadge} from '@/components/p6/P6BusinessBadge';
import {qualityReferenceLabel,operationalStatusEntry,riskScore,riskCriticalityEntry} from '@/lib/business/taxonomies';
import {eightDSteps,validateEightD,validateWhyTree,type EightD,type QualityRecordTable} from '@/lib/business/qualityRecords';
import {formatP6Date,formatP6DateTime,formatP6Currency} from '@/lib/p6-ui/formatters';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {qualityEightDEffectiveness} from './qualityEightDEffectiveness';
type Row=Record<string,unknown>;
const titles={project_risks:'Risque',project_actions:'Action',project_nonconformities:'Non-conformité'};
const narrative=(value:unknown)=>typeof value==='string'&&value.trim()?value:'Non renseigné';
/** Read mode is a synthesis, not a disabled wall of inputs. Edit reuses the same canonical command/form. */
export function QualityRecordDetail({table,row,people,actions,canWrite,onEdit,onClose,onAction,sourceLinks}:{table:QualityRecordTable;row:Row;people:{id:string;name:string}[];actions:Row[];canWrite:boolean;onEdit:()=>void;onClose:()=>void;onAction:(action:Row)=>void;sourceLinks?:ReactNode}){
 const english=useP6SelectorLanguage()==='EN';
 const risk=table==='project_risks',nc=table==='project_nonconformities',status=operationalStatusEntry(row.status);
 const owner=row.owner_employee_id?people.find(p=>p.id===row.owner_employee_id)?.name??'Ressource non accessible':narrative(row.owner_name);
 const raw=riskCriticalityEntry(riskScore(row.probability,row.impact)),residual=riskCriticalityEntry(riskScore(row.residual_probability,row.residual_impact));
 const eightD=validateEightD(row.eight_d)?row.eight_d:null,tree=validateWhyTree(row.five_whys)?row.five_whys:null;
 return <P6Drawer size={nc?'xl':'large'} expandable title={`${titles[table]} · ${narrative(row.title)}`} subtitle={String(row.code??'Référence non renseignée')} status={<P6SemanticBadge tone={status.tone} label={qualityReferenceLabel(risk?'risk_status':nc?'nc_status':'action_status',row.status)}/>} onClose={onClose} actions={canWrite?<P6Button onClick={onEdit}>Modifier{nc?' / traiter le 8D':''}</P6Button>:<p className="text-xs">Consultation : droit d’écriture non disponible dans ce contexte.</p>}>
  <P6PropertyGrid items={[{label:risk?'Propriétaire du risque':'Responsable',value:owner},{label:'Échéance / revue',value:formatP6Date(String(row.replanned_due_date??row.due_date??row.review_date??''))},{label:nc?'Criticité':risk?'Risque brut':'Priorité',value:risk?<P6SemanticBadge label={raw.label} tone={raw.tone}/>:qualityReferenceLabel(nc?'nc_severity':'action_priority',nc?row.severity:row.priority)},{label:'Contexte',value:String(row.project_code??row.project_name??'Projet contextualisé')}]} />
  <P6SectionCard title="Identification et contexte"><p className="whitespace-pre-wrap text-sm leading-6">{narrative(row.description)}</p></P6SectionCard>
  {sourceLinks&&<P6SectionCard title="Objets liés et origine canonique">{sourceLinks}</P6SectionCard>}
  {risk&&<><P6SectionCard title="Classification et évaluation"><P6PropertyGrid items={[{label:'Type',value:qualityReferenceLabel('risk_type',row.risk_type)},{label:'Catégorie',value:qualityReferenceLabel('risk_category',row.category)},{label:'Évaluation brute',value:<P6SemanticBadge label={riskScore(row.probability,row.impact)===null?'Risque brut non évalué':`${raw.label} · ${riskScore(row.probability,row.impact)}/16`} tone={raw.tone}/>},{label:'Évaluation résiduelle',value:<P6SemanticBadge label={riskScore(row.residual_probability,row.residual_impact)===null?'Résiduel non évalué':`${residual.label} · ${riskScore(row.residual_probability,row.residual_impact)}/16`} tone={residual.tone}/>}]} /></P6SectionCard><P6SectionCard title="Traitement et surveillance"><P6PropertyGrid columns={2} items={[{label:'Stratégie',value:qualityReferenceLabel('risk_strategy',row.response_strategy)},{label:'Prochaine revue',value:formatP6Date(String(row.review_date??''))}]}/><p className="mt-3 whitespace-pre-wrap text-sm">{narrative(row.mitigation_plan)}</p></P6SectionCard><P6Accordion title="Contingence, déclencheurs et impacts"><P6PropertyGrid columns={2} items={[{label:'Déclencheur',value:narrative(row.trigger_condition)},{label:'Contingence',value:narrative(row.contingency_plan)},{label:'Impact CA',value:formatP6Currency(typeof row.revenue_impact_amount==='number'?row.revenue_impact_amount:null)},{label:'Impact coûts',value:formatP6Currency(typeof row.cost_impact_amount==='number'?row.cost_impact_amount:null)},{label:'Impact délai',value:typeof row.schedule_impact_days==='number'?`${row.schedule_impact_days} j`:'Non évalué'}]}/></P6Accordion></>}
  {nc&&<><QualityEightDEvidence eightD={eightD} people={people} english={english}/><P6Accordion title="Étapes D1 à D8">{eightD?eightDSteps.map(([key,label])=><section key={key} className="space-y-1 border-b border-slate-200 py-3 text-sm dark:border-slate-700"><h3 className="font-semibold">{key.toUpperCase()} · {label} · {eightD.steps[key].status==='completed'?'Terminé':eightD.steps[key].status==='in_progress'?'En cours':'Non commencé'}</h3><p>{narrative(eightD.steps[key].summary)}</p><p className="text-xs">Preuve : {narrative(eightD.steps[key].evidence)}</p></section>):<p className="text-sm">{narrative(row.root_cause)}</p>}</P6Accordion><P6Accordion title="Causes et validation">{tree?<QualityCauseTree tree={tree}/>:<p className="text-sm">Analyse structurée non disponible.</p>}</P6Accordion></>}
  {!risk&&!nc&&<><P6SectionCard title="Origine et pilotage"><P6PropertyGrid columns={2} items={[{label:'Origine',value:qualityReferenceLabel('action_origin',row.source_entity_type??row.origin_type)},{label:'Objet source',value:narrative(row.source_reference??row.origin_reference)},{label:'Nature',value:qualityReferenceLabel('action_type',row.action_category)},{label:'Avancement',value:typeof row.progress_percent==='number'?`${row.progress_percent} %`:'Non renseigné'}]}/></P6SectionCard><P6SectionCard title="Résultat, preuve et efficacité"><P6PropertyGrid columns={2} items={[{label:'Résultat attendu',value:narrative(row.expected_result)},{label:'Résultat obtenu',value:narrative(row.actual_result)},{label:'Preuve',value:narrative(row.proof_reference)},{label:'Efficacité',value:qualityReferenceLabel('effectiveness',row.effectiveness_status)},{label:'Date de vérification',value:formatP6Date(String(row.effectiveness_review_date??''))},{label:'Commentaire efficacité',value:narrative(row.effectiveness_comment)}]}/></P6SectionCard></>}
  {(risk||nc)&&<P6SectionCard title="Plan d’actions canonique" description="Actions liées, sans ressaisie. Terminé ne signifie pas efficacité vérifiée." right={canWrite?<P6Button disabled={nc&&['closed','completed'].includes(String(row.status))} disabledReason="Rouvrez la NC selon ses règles avant d’ajouter une action." onClick={()=>onAction({})}>Créer une action</P6Button>:undefined}><P6DataTable<Row&{id:string}> label="Actions de l’objet" rows={actions.map(a=>({...a,id:String(a.id)}))} exportConfig={{fileName:`p6one-${row.code}-actions`}} columns={[{key:'code',label:'N° action',value:a=>String(a.code)},{key:'title',label:'Intitulé',value:a=>String(a.title)},{key:'status',label:'Statut',value:a=>qualityReferenceLabel('action_status',a.status),render:a=><P6GovernedBadge reference="action_status" value={a.status}/>},{key:'owner',label:'Responsable',value:a=>narrative(a.owner_name)},{key:'due',label:'Échéance',value:a=>String(a.due_date??''),filter:{kind:'date'},render:a=>formatP6Date(String(a.due_date??''))}]} actions={a=><P6Button onClick={()=>onAction(a)}>Voir</P6Button>}/></P6SectionCard>}
  <P6Accordion title="Preuves, commentaires et traçabilité"><P6PropertyGrid columns={2} items={[{label:'Preuve / document',value:narrative(row.evidence_url??row.proof_reference)},{label:'Commentaire',value:narrative(row.comments??row.closure_comment)},{label:'Création',value:formatP6DateTime(String(row.created_at??''))},{label:'Dernière modification',value:formatP6DateTime(String(row.updated_at??''))}]}/><p className="mt-3 text-xs">Les validations et versions restent gouvernées par les objets canoniques. Une consultation ne modifie aucun statut.</p></P6Accordion>
 </P6Drawer>;
}

function QualityEightDEvidence({eightD,people,english}:{eightD:EightD|null;people:{id:string;name:string}[];english:boolean}){
 const state=qualityEightDEffectiveness(eightD);
 const copy=english?{
  title:'8D and effectiveness',progress:'Progress',steps:'steps',state:'Effectiveness',legacy:'Structured 8D evidence unavailable',pending:'No decision recorded',
  incomplete:'Decision recorded with incomplete evidence',effective:'Verified effective',ineffective:'Verified ineffective',expected:'Expected result',criterion:'Effectiveness criterion',result:'Review result',date:'Review date',verifier:'Verifier',verifierUnavailable:'Verifier unavailable',evidence:'D6 evidence',comment:'Review comment',missing:'Not provided',
 }:{
  title:'Démarche 8D et efficacité',progress:'Progression',steps:'étapes',state:'Efficacité',legacy:'Preuve 8D structurée indisponible',pending:'Aucune décision enregistrée',
  incomplete:'Décision enregistrée, preuves incomplètes',effective:'Efficacité vérifiée',ineffective:'Inefficacité vérifiée',expected:'Résultat attendu',criterion:'Critère d’efficacité',result:'Résultat de la vérification',date:'Date de vérification',verifier:'Vérificateur',verifierUnavailable:'Vérificateur non accessible',evidence:'Preuve D6',comment:'Commentaire de vérification',missing:'Non renseigné',
 };
 const value=(text:string)=>text.trim()?text:copy.missing;
 const review=eightD?.effectiveness;
 const verifier=review?.verifierId?people.find(person=>person.id===review.verifierId)?.name??copy.verifierUnavailable:copy.missing;
 return <P6SectionCard title={copy.title}><P6PropertyGrid columns={2} items={[
  {label:copy.progress,value:eightD?`${eightDSteps.filter(([key])=>eightD.steps[key].status==='completed').length}/8 ${copy.steps}`:copy.legacy},
  {label:copy.state,value:<P6SemanticBadge label={copy[state]} tone={state==='effective'?'success':state==='ineffective'?'danger':state==='incomplete'?'warning':'neutral'}/>},
  ...(review&&eightD?[
   {label:copy.expected,value:value(review.expected)}, {label:copy.criterion,value:value(review.criterion)},
   {label:copy.result,value:value(review.result)}, {label:copy.date,value:formatP6Date(review.reviewDate,{locale:english?'en':'fr',fallback:copy.missing})},
   {label:copy.verifier,value:verifier}, {label:copy.evidence,value:value(eightD.steps.d6.evidence)}, {label:copy.comment,value:value(review.comment)},
  ]:[]),
 ]}/></P6SectionCard>;
}
