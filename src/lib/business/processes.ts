import {DocumentTemplateRegistry} from './architecture.ts';
import type {GateKind} from './gates.ts';

export type ProcessStage=Readonly<{id:string;label:string;kind:'step'|'gate'|'decision';shape?:'activity'|'gate'|'decision'|'event'|'handover'|'document';gate?:GateKind;inputs:readonly string[];outputs:readonly string[];roles:readonly string[];onRefusal?:string;phase?:string;objective?:string;criteria?:string;risks?:string;businessLink?:string}>;
export type BusinessProcess=Readonly<{processId:string;name:string;domain:string;objective:string;trigger:string;prerequisites:readonly string[];roles:readonly string[];stages:readonly ProcessStage[];inputs:readonly string[];outputs:readonly string[];kpis:readonly string[];alerts:readonly string[];responsibilities:string;exceptions:readonly string[];audit:string;canonicalObjects:readonly string[];availability:'DEFINITION';version:number;status:'DRAFT'|'ACTIVE'|'RETIRED';owner:string;effectiveFrom:string|null;effectiveTo:string|null;transitions?:readonly ProcessEdge[];raci?:readonly RaciRow[]}>;
const stage=(id:string,label:string,outputs:string[]=[],gate?:GateKind,onRefusal?:string):ProcessStage=>({id,label,kind:gate?'gate':'step',...(gate?{gate}:{}),inputs:[],outputs,roles:['Responsable métier autorisé'],...(onRefusal?{onRefusal}:{})});
const process=(p:Omit<BusinessProcess,'roles'|'responsibilities'|'audit'|'availability'|'version'|'status'|'owner'|'effectiveFrom'|'effectiveTo'>):BusinessProcess=>({...p,roles:['Responsable métier','Approbateur autorisé'],responsibilities:'Producteur et approbateur selon droits tenant/grant ; séparation des contrôles de livraison.',audit:'Acteur, source d’autorité, tenant cible, objet/version, motif, résultat et date des commandes réelles.',availability:'DEFINITION',version:1,status:'DRAFT',owner:'Gouvernance P6ONE',effectiveFrom:null,effectiveTo:null});
export const ProcessCatalog:readonly BusinessProcess[]=[
 process({processId:'COMMERCE',name:'Du besoin au projet',domain:'commerce',objective:'Qualifier, chiffrer et sécuriser les engagements avant transfert au projet.',trigger:'Besoin client identifié',prerequisites:['Organisation canonique','Responsable commercial','Droits Commerce'],inputs:['OPPORTUNITIES'],outputs:['QUOTE','ORDER','CONTRACT','LAUNCH_REVIEW'],canonicalObjects:['ThirdParty','Contact','Opportunity','Quote','Order','Contract','Project'],kpis:['WinRate','GrossMargin'],alerts:['Dossier incomplet','Marge sous seuil','Écart commande critique'],exceptions:['Refus client : clôture motivée ou nouvelle version','Pas de GO sans dossier économique construit'],stages:[stage('lead','Besoin client identifié'),stage('qualify','Qualification du besoin'),stage('opportunity','Opportunité',['OPPORTUNITIES']),stage('qualification-gate','Gate 1 — Qualification AO',[],'QUALIFICATION','Non : abandon / perte motivée'),stage('requirements','Exigences & solution',['TECHNICAL']),stage('costing','Chiffrage & proposition financière',['COSTING']),stage('quote','Offre & devis',['QUOTE']),stage('offer-review','Revue du dossier économique',['OFFER_REVIEW'],'AVV','Correction puis nouvelle revue'),stage('decision','Gate 2 — Revue GO / NOGO',['GO_NO_GO'],'QUOTE','NOGO : abandon interne ; sinon poursuivre ou réviser le chiffrage'),stage('send','Soumission & négociation'),stage('accept','Acceptation / Refus client',['ACCEPTANCE']),stage('order','Commande & contrat',['ORDER','CONTRACT']),stage('order-review','Revue de commande',['ORDER_CHECK'],'ORDER','Écart critique : lancement bloqué'),stage('handover','Handover — Commerce → Projet',['TECHNICAL','COSTING','QUOTE','ORDER','CONTRACT'],'HANDOVER','Transmission incomplète : compléter'),stage('project','Projet créé',['LAUNCH_REVIEW']),stage('kickoff','Cadrage & lancement (Kick-Off)',['KICKOFF'])]}),
 process({processId:'AVV',name:'Revue avant-vente',domain:'commerce',objective:'Évaluer un dossier chiffré complet, pas uniquement une marge.',trigger:'Dossier prêt à revue',prerequisites:['Besoin et périmètre','Chiffrage versionné','Coûts, prix, marge','Ressources, macro-planning, risques, qualité, sous-traitance, hypothèses et livrables'],inputs:['TECHNICAL','COSTING','QUOTE'],outputs:['GO_NO_GO','OFFER_REVIEW'],canonicalObjects:['Opportunity','Quote','Risk'],kpis:['GateScore','GrossMargin'],alerts:['KO critique','Preuve requise absente'],exceptions:['N/A neutre, retiré du poids applicable','Dérogation explicite et auditée, uniquement si modèle autorise'],stages:[stage('build','Construire le dossier',['TECHNICAL','COSTING']),stage('review','Revue du dossier avant-vente',['OFFER_REVIEW'],'AVV','Correction puis nouvelle version'),stage('score','Gate 2 — Revue GO / NOGO',['GO_NO_GO'],'QUOTE','NOGO : abandon interne ; sinon poursuivre ou réviser le chiffrage'),stage('approve','Décision humaine et snapshot économique'),stage('handover','Transmission du dossier approuvé')]}),
 process({processId:'PROJECT',name:'Du lancement à la clôture projet',domain:'projects',objective:'Exécuter et livrer le périmètre approuvé avec traçabilité coûts/délais/qualité.',trigger:'Projet créé (commercial ou direct)',prerequisites:['Origine renseignée','Chrono serveur','Droits Projets'],inputs:['ORDER','CONTRACT','TECHNICAL'],outputs:['PROJECT_360','CLOSURE','LESSONS'],canonicalObjects:['Project','WBSNode','Planning','Assignment','Time','Deliverable','Risk','Action','Cost'],kpis:['OTD','OQD','DoD','GrossMargin'],alerts:['Retard','KO contrôle','Coût non renseigné'],exceptions:['Facturation dépend du ledger canonique ; ne pas simuler un paiement','Toute révision conserve la baseline précédente','RUN / MCO seulement si prévu au contrat'],stages:[stage('create','Projet créé'),stage('handover','Dossier commercial transmis'),stage('kickoff','Cadrage & lancement (Kick-Off)',['KICKOFF']),stage('wbs','Structure WBS & planning',['WBS','PLANNING']),stage('launch','Project Ready',['LAUNCH_REVIEW'],'LAUNCH','Compléter le cadrage'),stage('design','Conception & validation si requise',[],'DESIGN','Spécification à corriger'),stage('staffing','Ressources & affectations'),stage('execute','Production / réalisation'),stage('time','Suivi temps / coûts'),stage('deliverables','Livrables',['DELIVERABLE']),stage('quality','Contrôles internes & qualité'),stage('copil','COPIL',['COPIL']),stage('ready-delivery','Ready for Delivery',[],'READY_FOR_DELIVERY','Contrôles incomplets : reprendre'),stage('delivery','Livraison'),stage('accept','Acceptation client',['ACCEPTANCE']),stage('invoice','Facturation finale'),stage('lessons','Retour d’expérience & satisfaction',['LESSONS']),stage('close','Revue de clôture',['CLOSURE'],'CLOSURE','Points ouverts à traiter'),stage('closed','Projet clôturé / RUN selon contrat')]}),
 process({processId:'DELIVERABLE',name:'Validation et livraison',domain:'projects',objective:'Ne pas transmettre avant les contrôles internes requis.',trigger:'Livrable créé',prerequisites:['Projet autorisé','Producteur désigné','Politique de contrôle canonique'],inputs:['DELIVERABLE'],outputs:['SELF_CHECK','CROSS_CHECK','ACCEPTANCE'],canonicalObjects:['Deliverable','Project','Document'],kpis:['OTD','OQD','DoD'],alerts:['Contrôle manquant','Producteur = contrôleur croisé','Preuve de transmission absente'],exceptions:['Rejet : correction et nouvelle revue','Transmission constatée avec preuve, pas email simulé'],stages:[stage('create','Création',['DELIVERABLE']),stage('work','Travail'),stage('self','Auto-contrôle',['SELF_CHECK'],'SELF_CHECK','Correction'),stage('cross','Contrôle croisé',['CROSS_CHECK'],'CROSS_CHECK','Correction'),stage('approval','Approbation selon politique'),stage('send','Transmission au client'),stage('accept','Acceptation / rejet',['ACCEPTANCE']),stage('close','Clôture')]}),
 process({processId:'DOCUMENT',name:'Cycle documentaire',domain:'documents',objective:'Préserver références, versions et décisions.',trigger:'Document créé',prerequisites:['Objet source','Template/version','Droits documentaires'],inputs:[],outputs:[],canonicalObjects:['Document','Version','Template'],kpis:[],alerts:['Version obsolète','Approbation manquante'],exceptions:['Version diffusée immuable ; révision explicite'],stages:[stage('draft','Brouillon'),stage('review','Revue'),stage('approval','Approbation'),stage('release','Diffusion'),stage('revision','Révision'),stage('archive','Archivage')]}),
 process({processId:'ACTION',name:'Cycle d’action',domain:'all',objective:'Assigner, vérifier et clôturer une action tracée.',trigger:'Action ouverte',prerequisites:['Objet source','Responsable'],inputs:[],outputs:['ACTIONS'],canonicalObjects:['Action','Project','Risk'],kpis:[],alerts:['Échéance dépassée','Action bloquée'],exceptions:['Blocage : motif et prochaine action'],stages:[stage('open','Ouverte'),stage('assigned','Assignée'),stage('progress','En cours'),stage('blocked','Bloquée'),stage('completed','Terminée'),stage('verified','Vérifiée'),stage('closed','Clôturée')]}),
];
export function processDocuments(p:BusinessProcess){const keys=new Set([...p.inputs,...p.outputs,...p.stages.flatMap(s=>[...s.inputs,...s.outputs])]);return DocumentTemplateRegistry.filter(t=>keys.has(t.key));}
// Only definitions. This catalog does not execute a gate or grant a permission.
export const ProcessArchitecture=['PROCESS','STAGES','GATES','CHECKLISTS','FORMS','DOCUMENTS','DATA','KPI','ALERTS','EXPORTS','AUDIT'] as const;

export const ProcessShapeRegistry={activity:{label:'Activité',shape:'rectangle',tone:'neutral'},gate:{label:'Validation',shape:'diamond',tone:'warning'},decision:{label:'Décision',shape:'diamond',tone:'info'},event:{label:'Début / fin',shape:'circle',tone:'neutral'},handover:{label:'Transmission',shape:'rectangle',tone:'success'},document:{label:'Document',shape:'document',tone:'neutral'}} as const;
export const RaciRoles=['Commercial','Expert','Chef de projet','PMO','Opérations','Finance','Qualité','Ressources','Client','Fournisseur','Sous-traitant'] as const;
export const ProcessBusinessDestinations=[
 {path:'/rh',module:'resources',label:'Synthèse Ressources'},
 {path:'/rh/ressources',module:'resources',label:'Ressources'},
 {path:'/rh/architecture',module:'resources',label:'Référentiels Ressources'},
 {path:'/rh/charge',module:'resources',label:'Charge & capacité'},
 {path:'/rh/charge?charge_view=needs',module:'resources',label:'Besoins de ressources'},
 {path:'/rh/charge?charge_view=assignments',module:'resources',label:'Affectations'},
 {path:'/rh/competences',module:'resources',label:'Compétences'},
 {path:'/rh/temps-activites',module:'resources',label:'Temps & activités'},
 {path:'/rh/absences',module:'resources',label:'Absences'},
 {path:'/rh/onboarding',module:'resources',label:'Intégration'},
 {path:'/rh/recrutement',module:'resources',label:'Recrutement'},
 {path:'/rh/entretiens',module:'resources',label:'Entretiens'},
 {path:'/commerce',module:'commerce',label:'Cockpit Commerce'},
 {path:'/commerce/tiers',module:'commerce',label:'Organisations & contacts'},
 {path:'/commerce/workflow?section=reviews',module:'commerce',label:'Revues & checklists Commerce'},
 {path:'/commerce/workflow?section=documents',module:'commerce',label:'Fiches techniques & chiffrages'},
 {path:'/avant-vente',module:'commerce',label:'Offres & devis'},
 {path:'/commandes',module:'commerce',label:'Commandes & contrats'},
 {path:'/projects',module:'projects',label:'Portefeuille projets'},
 {path:'/projects/gantt',module:'projects',label:'Planning projet'},
 {path:'/projects/workflow?section=reviews',module:'projects',label:'Revues projet'},
 {path:'/projects/workflow?section=deliveries',module:'projects',label:'Contrôles de livraison'},
 {path:'/documents/bibliotheque',module:'documents',label:'Bibliothèque documentaire'},
] as const;
export type RaciRole=typeof RaciRoles[number];
export type ProcessNode=Readonly<{id:string;label:string;shape:keyof typeof ProcessShapeRegistry;stage:ProcessStage;phase:string}>;
export type ProcessEdge=Readonly<{from:string;to:string;label?:string;kind:'forward'|'branch'|'loop'}>;
export type RaciRow=Readonly<{id:string;label:string;assignments:Partial<Record<RaciRole,'R'|'A'|'C'|'I'>>}>;

/** All views consume these same definitions. No per-module process copy. */
export function processGraph(p:BusinessProcess):{nodes:ProcessNode[];edges:ProcessEdge[]} {
 const extra:ProcessStage[]=[];
 const forward:ProcessEdge[]=p.stages.slice(1).map((s,i)=>({from:p.stages[i].id,to:s.id,kind:'forward'}));
 const edges:ProcessEdge[]=[...forward];
 const branch=(from:string,to:string,label:string,kind:'branch'|'loop'='loop')=>{if(p.stages.some(s=>s.id===from)&&p.stages.some(s=>s.id===to))edges.push({from,to,label,kind});};
 if(p.processId==='COMMERCE'){
  extra.push({...stage('lost','Abandon / Perdue'),objective:'NOGO interne : abandon motivé. Refus client définitif : affaire perdue. Ne pas confondre ces deux issues.',onRefusal:'Conserver la décision, le motif et le post-mortem avant clôture. Aucune commande ni conversion projet.'});
  edges.push({from:'qualification-gate',to:'lost',label:'Non : abandon motivé',kind:'branch'});
  edges.push({from:'decision',to:'lost',label:'NOGO : abandon interne',kind:'branch'});
  const goEdge=edges.findIndex(e=>e.from==='decision'&&e.to==='send');
  if(goEdge>=0)edges[goEdge]={...edges[goEdge],label:'GO : poursuivre'};
  branch('decision','costing','Réviser le chiffrage');
  branch('accept','quote','Négociation / révision');
  edges.push({from:'accept',to:'lost',label:'Refus définitif',kind:'branch'});
  branch('order-review','order','Écarts : corriger');
 }else if(p.processId==='DELIVERABLE'){
  branch('self','work','KO : correction');branch('cross','work','KO : correction');branch('accept','work','Rejet : nouvelle version');
 }else if(p.processId==='PROJECT'){
  branch('launch','kickoff','Non : compléter le cadrage');branch('quality','execute','KO : correction');branch('accept','execute','Rejet : reprise');branch('close','lessons','Points ouverts');
 }else if(p.processId==='AVV'){
  extra.push({...stage('lost','Abandon interne'),objective:'NOGO pendant la construction de l’offre : abandon motivé, sans commande ni projet.'});
  edges.push({from:'score',to:'lost',label:'NOGO : abandon interne',kind:'branch'});
  branch('review','build','Compléter le dossier');branch('approve','build','Réviser le chiffrage');
 }
 else if(p.processId==='DOCUMENT'){branch('approval','draft','Refus : correction');branch('revision','draft','Nouvelle version');}
 else if(p.processId==='ACTION'){branch('blocked','assigned','Déblocage motivé');branch('verified','progress','Correction');}
 if(p.transitions){extra.length=0;edges.splice(0,edges.length,...p.transitions);}
 const all=[...p.stages,...extra];
 return {nodes:all.map((s,i)=>({id:s.id,label:s.label,stage:s,shape:s.shape??(s.id==='handover'?'handover':s.kind==='gate'?'gate':s.kind==='decision'||s.id==='accept'?'decision':i===0||s.id==='lost'||s.id==='closed'||s.id==='archive'?'event':'activity'),phase:s.phase??(p.processId==='COMMERCE'?i<4?'Qualification':i<9?'Construction de l’offre':i<12?'Engagement client':'Transmission & lancement':p.processId==='PROJECT'?i<5?'Cadrage & lancement':i<13?'Exécution & contrôle':'Livraison & clôture':p.domain==='commerce'?'Avant-vente':'Cycle métier')})),edges};
}
export function processRaci(p:BusinessProcess):RaciRow[]{
 if(p.raci)return p.stages.map(s=>({id:s.id,label:s.label,assignments:p.raci!.find(r=>r.id===s.id)?.assignments??{}}));
 return p.stages.map(s=>{
  const commercial=p.domain==='commerce';
  const accountable:RaciRole=commercial?'Commercial':p.processId==='PROJECT'||p.processId==='DELIVERABLE'?'Chef de projet':'Opérations';
  const responsible:RaciRole=s.id==='costing'?'Expert':s.id==='quality'||s.gate==='QUALITY_APPROVAL'?'Qualité':s.id==='accept'?'Client':s.id==='handover'?'Chef de projet':s.id==='invoice'?'Finance':commercial?'Expert':'Opérations';
  const assignments:Partial<Record<RaciRole,'R'|'A'|'C'|'I'>>={Commercial:commercial?'C':'I',Expert:'C',PMO:'I',Finance:'C',Qualité:'C',Ressources:'C',Client:'I',Fournisseur:'I','Sous-traitant':'I'};
  assignments[responsible===accountable?'Expert':responsible]='R';assignments[accountable]='A';
  return {id:s.id,label:s.label,assignments};
 });
}
export function processLinks(p:BusinessProcess,orgId:string,allowedModules:readonly string[]){
 const root=`/${encodeURIComponent(orgId)}`;
 const links=[{module:'commerce',label:'Opportunités & AVV',href:`${root}/commerce/workflow`},{module:'commerce',label:'Offres & devis',href:`${root}/avant-vente`},{module:'projects',label:'Portefeuille projets',href:`${root}/projects`},{module:'projects',label:'Exécution & revues',href:`${root}/projects/workflow`},{module:'documents',label:'Bibliothèque documentaire',href:`${root}/documents/bibliotheque`}];
 return links.filter(l=>allowedModules.includes(l.module)&&(p.domain==='all'||l.module===p.domain||l.module==='documents'||p.processId==='COMMERCE'&&l.module==='projects'));
}
/** References open an actual related surface, not a fictional document or workflow execution. */
export function processStageLinks(p:BusinessProcess,stage:ProcessStage,orgId:string,allowedModules:readonly string[]){
 const links=processLinks(p,orgId,allowedModules),root=`/${encodeURIComponent(orgId)}`;
 if(allowedModules.includes('commerce')&&p.domain==='commerce'){
  if(['costing','quote','order','order-review','build'].includes(stage.id))return [{module:'commerce',label:stage.id==='costing'||stage.id==='build'?'Fiches techniques & chiffrages':'Offres & commandes',href:root+'/commerce/workflow?section=documents'}];
  if(stage.gate)return [{module:'commerce',label:'Revues & checklists',href:root+'/commerce/workflow?section=reviews'}];
 }
 if(allowedModules.includes('projects')&&p.domain==='projects'){
  if(p.processId==='DELIVERABLE'||['deliverables','quality','ready-delivery','delivery'].includes(stage.id))return [{module:'projects',label:'Livrables & contrôles',href:root+'/projects/workflow?section=deliveries'}];
  if(stage.gate)return [{module:'projects',label:'Revues projet',href:root+'/projects/workflow?section=reviews'}];
  if(stage.id==='wbs')return [{module:'projects',label:'Planning & structure des projets',href:root+'/projects/gantt'}];
 }
 return links;
}
