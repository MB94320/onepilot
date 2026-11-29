import type { OnepilotPdfConfig, OnepilotPdfTable, PdfValue } from "./onepilotPdf";

import {deliveryIsOverdue} from '../business/deliveryDate.ts';

type Row = Record<string, unknown>;
type Scope = { table:OnepilotPdfTable; ids?:string[]; filters:Record<string,string[]> };
type ReportInput = { project:Row; context:string; filters:Record<string,unknown>; scopes:Record<string,Scope>; tasks:Row[]; actions:Row[]; milestones:Row[]; deliverables:Row[]; risks:Row[]; nonconformities:Row[]; skills:Row[]; gaps:Row[]; assignments:Row[]; financials:Row[]; satisfaction:Row[]; audit:Row[]; auditResponses:Row[]; generatedAt?:string };
const num=(value:unknown):number|null=>value==null||value===""?null:Number.isFinite(Number(value))?Number(value):null;
const closed=(row:Row)=>Boolean(row.archived_at)||["closed","done","completed","cancelled","archived","delivered","accepted"].includes(String(row.status));
const value=(entry:unknown):PdfValue=>entry==null?null:typeof entry==="object"?JSON.stringify(entry):String(entry);

/** One report from all loaded chapters. Mounted table scopes override their exact exported datasets. */
export function buildProjectReportConfig(input:ReportInput):OnepilotPdfConfig {
 const p=input.project;
 const scoped=(title:string,rows:Row[])=>{
  const ids=input.scopes[title]?.ids;
  return ids ? rows.filter(row=>ids.includes(String(row.id))) : rows;
 };
 const reportTasks=scoped("Tableau WBS multi-projets",input.tasks);
 const reportActions=scoped("Décisions et actions prioritaires",input.actions);
 const reportDeliverables=scoped("Livrables et critères d’acceptation",input.deliverables);
 const reportRisks=scoped("Registre des risques",input.risks);
 const reportNcs=scoped("Non-conformités et actions correctives",input.nonconformities);
 const reportSkills=scoped("Besoins en compétences",input.skills);
 const reportGaps=scoped("Écarts et plan de développement",input.gaps);
 const reportAssignments=scoped("Équipe et plan de charge",input.assignments);
 const reportFinancials=scoped("Synthèse financière et EVM",input.financials);
 const today=(input.generatedAt||new Date().toISOString()).slice(0,10);
 const latest=reportFinancials.slice().sort((a,b)=>String(a.period_start).localeCompare(String(b.period_start))).at(-1)||{};
 const alerts:string[]=[],recommendations:string[]=[];
 const spi=num(latest.spi),cpi=num(latest.cpi);
 const bac=num(latest.bac??p.ordered_budget??p.budget_amount),ac=num(latest.ac??latest.actual_cost??p.consumed_budget);
 const progress=num(p.progress_percent);
 const lateTasks=reportTasks.filter(row=>!closed(row)&&String(row.due_date||"")!==""&&String(row.due_date).slice(0,10)<today);
 const lateDeliverables=reportDeliverables.filter(row=>deliveryIsOverdue(row,today));
 const critical=reportRisks.filter(row=>!closed(row)&&(num(row.inherent_score)??((num(row.probability)??0)*(num(row.impact)??0)))>=12);
 const ncs=reportNcs.filter(row=>!closed(row));
 const gaps=reportGaps.filter(row=>(num(row.gap)??0)>0);
 if(spi!=null&&spi<1){alerts.push(`Retard de valeur acquise : SPI ${spi.toFixed(2)}.`);recommendations.push("Revoir le chemin critique et les dates des tâches en retard.");}
 if(cpi!=null&&cpi<1){alerts.push(`Efficacité coût dégradée : CPI ${cpi.toFixed(2)}.`);recommendations.push("Revoir les coûts consommés et le reste à faire.");}
 if(bac!=null&&ac!=null&&ac>bac){alerts.push(`Budget dépassé de ${(ac-bac).toLocaleString("fr-FR")} (devise du projet).`);recommendations.push("Arbitrer le dépassement budgétaire avant de nouveaux engagements.");}
 if(critical.length){alerts.push(`${critical.length} risque(s) critique(s) ouvert(s), score au moins égal à 12.`);recommendations.push("Revoir les plans de réduction et les responsables des risques critiques.");}
 if(ncs.length){alerts.push(`${ncs.length} non-conformité(s) ouverte(s).`);recommendations.push("Vérifier les actions correctives et les preuves de clôture des non-conformités.");}
 if(lateDeliverables.length){alerts.push(`${lateDeliverables.length} livrable(s) en retard à la date du rapport.`);recommendations.push("Confirmer les dates de livraison et les critères d’acceptation des livrables en retard.");}
 if(lateTasks.length)alerts.push(`${lateTasks.length} tâche(s) en retard à la date du rapport.`);
 if(gaps.length){alerts.push(`${gaps.length} écart(s) ressource / compétence dans le périmètre.`);recommendations.push("Évaluer les niveaux manquants et organiser le développement des compétences requises.");}
 const definitions:Record<string,string>={code:"Référence",name:"Libellé",title:"Libellé",status:"Statut",priority:"Priorité",progress_percent:"Avancement (%)",due_date:"Échéance",start_date:"Début",end_date:"Fin",planned_date:"Date planifiée",replanned_date:"Date replanifiée",actual_delivery_date:"Date de remise constatée",owner_name:"Responsable",resource_name:"Ressource",skill_name:"Compétence",required_level:"Niveau requis",current_level:"Niveau actuel",minimum_people:"Effectif minimum",importance:"Importance",planned_hours:"Charge prévue (h)",actual_hours:"Charge réelle (h)",gap:"Écart",evidence:"Preuve",action:"Action",period_start:"Période",pv:"Valeur planifiée",ev:"Valeur acquise",ac:"Coût réel",bac:"Budget à terminaison",cpi:"CPI",spi:"SPI",survey_month:"Mois",overall_score:"Score global",answer:"Réponse",comment:"Commentaire",evidence_reference:"Preuve",created_at:"Date",entity_table:"Objet",reason:"Motif",question_id:"Question",inherent_score:"Criticité",mitigation_plan:"Plan de réduction",probability:"Probabilité",impact:"Impact",acceptance_criteria:"Critères d’acceptation",description:"Description",justification:"Justification",assignment_role:"Rôle",allocation_percent:"Allocation",cost_variance:"Écart coût",schedule_variance:"Écart délai"};
 function table(title:string,rows:Row[],keys:string[]):OnepilotPdfTable{return input.scopes[title]?.table||{title,columns:keys.map(key=>definitions[key]||key),rows:rows.map(row=>keys.map(key=>value(row[key])))};}
 const actions=table("Décisions et actions prioritaires",reportActions,["code","title","status","priority","owner_name","due_date","progress_percent"]);
 const deliveries=table("Livrables et critères d’acceptation",reportDeliverables,["code","name","status","planned_date","replanned_date","actual_delivery_date","acceptance_criteria"]);
 const risks=table("Registre des risques",reportRisks,["code","title","status","probability","impact","inherent_score","mitigation_plan"]);
 const chapters:NonNullable<OnepilotPdfConfig["chapters"]>=[
  {title:"1. Synthèse projet",summary:[`Projet ${String(p.code||"")} - ${String(p.name||"")}.`,`Avancement déclaré : ${progress==null?"non renseigné":progress+" %"}.`,`Statut enregistré : ${String(p.status||"Non renseigné")}.`],tables:[table("Identité du projet",[p],["code","name","description","status","start_date","end_date"]) ]},
  {title:"2. Cockpit / santé",summary:[spi==null?"SPI non disponible dans le périmètre.":spi<1?"Le SPI indique un retard par rapport à la valeur planifiée.":"Le SPI est au moins égal à 1 : la valeur acquise atteint la valeur planifiée.",cpi==null?"CPI non disponible dans le périmètre.":cpi<1?"Les coûts dépassent la valeur acquise.":"La valeur acquise couvre les coûts consommés."],tables:[actions,...(input.scopes["Santé synthétique du projet"]?[input.scopes["Santé synthétique du projet"].table]:[])],charts:[{title:"Avancement physique",legend:"Part déclarée comme achevée dans le périmètre du projet",kind:"donut",values:progress==null?[]:[{label:"Avancement",value:progress}]}]},
  {title:"3. WBS / planning",summary:[`${reportTasks.length} tâche(s), ${lateTasks.length} en retard dans le périmètre.`],tables:[table("WBS et tâches",reportTasks,["code","name","status","priority","start_date","due_date","progress_percent","planned_hours","actual_hours"]),table("Jalons",input.milestones,["code","name","status","planned_date"])],charts:[{title:"Trajectoire des tâches",legend:"Flèche de séquence et avancement déclaré des premières tâches du périmètre",kind:"timeline",values:reportTasks.map(row=>({label:`${String(row.code||"")} ${String(row.name||row.title||"")}`.trim(),value:num(row.progress_percent)??0}))}]},
  {title:"4. Compétences",summary:[`${reportSkills.length} besoin(s) de compétences et ${gaps.length} écart(s) recensé(s).`],tables:[table("Équipe et plan de charge",reportAssignments,["resource_name","assignment_role","start_date","end_date","allocation_percent","planned_hours","actual_hours"]),table("Besoins en compétences",reportSkills,["skill_name","required_level","importance","minimum_people","planned_hours","justification"]),table("Écarts et plan de développement",reportGaps,["resource_name","skill_name","required_level","current_level","gap","evidence","action"])],charts:[{title:"Besoins de compétences",legend:"Niveau requis sur 4",values:reportSkills.filter(row=>num(row.required_level)!=null).map(row=>({label:String(row.skill_name),value:Number(row.required_level)}))}]},
  {title:"5. Qualité / risques",summary:[`${critical.length} risque(s) critique(s), ${ncs.length} non-conformité(s) ouverte(s), ${lateDeliverables.length} livrable(s) en retard.`],tables:[deliveries,risks,table("Non-conformités et actions correctives",reportNcs,["code","title","status","owner_name","due_date","root_cause","corrective_action","effectiveness_status"]),table("Audit et conformité projet",input.audit,["created_at","entity_table","action","reason"]),table("Référentiel et résultats détaillés de l’audit",input.auditResponses,["question_id","answer","score","comment","evidence_reference"])],charts:[{title:"Matrice de criticité des risques",legend:"Probabilité x impact, zones verte, ambre et rouge",kind:"matrix",values:reportRisks.map(row=>({label:`${String(row.code||"")} ${String(row.title||"")}`.trim(),value:num(row.inherent_score)??((num(row.probability)??0)*(num(row.impact)??0))}))}]},
  {title:"6. Finance / EVM",summary:[bac==null||ac==null?"Comparaison budget / consommation non disponible.":`Budget : ${bac.toLocaleString("fr-FR")}. Consommation : ${ac.toLocaleString("fr-FR")}. Écart : ${(bac-ac).toLocaleString("fr-FR")} (${String(p.currency||"devise non renseignée")}).`],tables:[table("Historique satisfaction",input.satisfaction,["survey_month","overall_score","customer_listening_score","planning_score","technical_skills_score","monitoring_score","risk_management_score"]),table("Synthèse financière et EVM",reportFinancials,["period_start","pv","ev","ac","bac","cpi","spi","cost_variance","schedule_variance"])],charts:[{title:"Valeur acquise",legend:"Valeur acquise par période, devise du projet",values:reportFinancials.filter(row=>num(row.ev)!=null).map(row=>({label:String(row.period_start),value:Number(row.ev)}))}]},
  {title:"7. Alertes",summary:alerts.length?alerts:["Aucun signal d’alerte détecté dans les données disponibles du périmètre."],charts:alerts.length?[{title:"Chaîne des alertes",legend:"Lecture séquentielle des signaux à arbitrer",kind:"arrow",values:alerts.map((label,index)=>({label,value:index+1}))}]:[]},
  {title:"8. Recommandations",summary:recommendations.length?[...new Set(recommendations)]:["Aucune recommandation corrective déduite des données disponibles."],charts:recommendations.length?[{title:"Plan de recommandations",legend:"Séquence de traitement proposée à partir des données disponibles",kind:"arrow",values:[...new Set(recommendations)].map((label,index)=>({label,value:index+1}))}]:[]},
 ];
 return {title:`${String(p.code||"")} - ${String(p.name||"Projet")}`,subtitle:"Rapport projet - Cockpit, WBS, Compétences, Qualité et Finance",context:input.context,generatedAt:input.generatedAt,filters:{...input.filters,...Object.fromEntries(Object.entries(input.scopes).flatMap(([title,scope])=>Object.entries(scope.filters).filter(([,values])=>values.length).map(([key,values])=>[`${title} / ${key}`,values])))},kpis:[{label:"Avancement déclaré (%)",value:progress},{label:"Risques critiques ouverts",value:critical.length},{label:"Livrables en retard",value:lateDeliverables.length},{label:"Écarts de compétences",value:gaps.length}],tables:[],chapters};
}
