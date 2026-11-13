import type {OnepilotPdfConfig} from '../projects/onepilotPdf';
import {ptfChapters} from './ptf.ts';
import {formatP6Date,formatP6DateTime,formatP6Currency} from '../p6-ui/formatters.ts';

/** Only the server's explicitly classified projection is accepted here. */
export type CommercialPdfData={
 kind:'TECHNICAL_SHEET'|'CLIENT_PROPOSAL'|'PTF_CLIENT_PROPOSAL';reference:string;version:number;
 generatedAt:string;client:string;opportunity:string;author:string;currency:string;
 scope:string;planning:string;terms:Record<string,string>;validUntil?:string|null;
 lines:{lot:string;designation:string;quantity:string;unit:string;unitSalePrice:string;unitCost?:string}[];
 saleMinor:number;costMinor?:number;marginMinor?:number;risks?:string[];assumptions?:string[];
 ptf?:{id:string;content:Record<string,string>;createdAt:string;createdBy?:string;validatedBy?:string|null;approvedBy?:string|null;approvedAt:string;sourceVersionId?:string|null;status:string;isFixture:boolean|null;clientEventType:string|null;clientEventId:string|null};
};
const labels:Record<string,string>={paymentTerms:'Conditions de paiement',deliveryDate:'Date de livraison convenue',deliverables:'Livrables et critères d’acceptation',quality:'Exigences qualité',clauses:'Clauses contractuelles'};
export function commercialPdfConfig(data:CommercialPdfData):OnepilotPdfConfig{
 const internal=data.kind==='TECHNICAL_SHEET';
 const money=(minor:number)=>formatP6Currency(minor/100,{currency:data.currency,precision:2});
 const total=(quantity:string,price:string)=>Math.round(Number(quantity)*Number(price)*100);
 const config:OnepilotPdfConfig={brand:'p6one',generatedAt:data.generatedAt,
  title:`${internal?'Fiche technique interne':'Proposition commerciale'} · ${data.reference}`,
  subtitle:`Version ${data.version} · Chiffrage publié`,
  context:internal?'Document interne — diffusion restreinte':'Document client — aucune signature ni diffusion automatique',
  filters:{Client:data.client,Opportunité:data.opportunity,Auteur:data.author,Référence:data.reference,Version:data.version,Statut:'Publié'},
  kpis:[{label:'Total offre',value:money(data.saleMinor)},...(internal?[{label:'Coût interne',value:money(data.costMinor??0)},{label:'Marge interne',value:money(data.marginMinor??0)}]:[])],
  tables:[{title:'Lots et prestations',columns:['Lot','Désignation','Quantité','Unité','Prix unitaire vente','Total vente',...(internal?['Coût unitaire interne','Coût total interne']:[])],rows:data.lines.map(l=>[l.lot,l.designation,l.quantity,l.unit,money(Math.round(Number(l.unitSalePrice)*100)),money(total(l.quantity,l.unitSalePrice)),...(internal?[money(Math.round(Number(l.unitCost??0)*100)),money(total(l.quantity,l.unitCost??'0'))]:[])])}],
  chapters:[{title:'Périmètre',summary:[data.scope]},{title:'Planning et livrables',summary:[data.planning]},
   {title:'Conditions commerciales',summary:[`Validité de l’offre : ${data.validUntil&&/^\d{4}-\d{2}-\d{2}$/.test(data.validUntil)?new Intl.DateTimeFormat('fr-FR',{timeZone:'UTC'}).format(new Date(`${data.validUntil}T00:00:00Z`)):'Non renseignée'}`,...Object.entries(data.terms).filter(([,v])=>v).map(([k,v])=>`${labels[k]??k} : ${v}`)]},
   ...(internal?[{title:'Hypothèses internes',summary:data.assumptions??[]},{title:'Risques internes',summary:data.risks??[]}]:[])],
 };
 if(data.kind==='PTF_CLIENT_PROPOSAL'){
  if(!data.ptf||data.ptf.status!=='APPROVED')throw Error('PTF_DOCUMENT_APPROVED_CURRENT_REQUIRED');
  const proposal=data.ptf;
  const identity:Record<string,string>={reference:data.reference,client:data.client,opportunity:data.opportunity,version:`V${data.version}`,date:formatP6Date(proposal.createdAt),author:proposal.createdBy??'Non renseigné',verifier:proposal.validatedBy??'Non renseigné',approver:`${proposal.approvedBy??'Non renseigné'} · approbation interne ${formatP6DateTime(proposal.approvedAt)}`,version_history:proposal.sourceVersionId?`Version source conservée : ${proposal.sourceVersionId}`:'Aucune version source',amount:money(data.saleMinor),currency:data.currency,validity:formatP6Date(data.validUntil,{fallback:'Non renseignée'})};
  return {...config,title:`Proposition technique et financière · ${data.reference}`,subtitle:`PTF V${data.version} approuvée en interne · ${proposal.id}`,
   context:proposal.isFixture?'Simulation QA explicite — aucun accord client réel ni preuve industrielle. Document client, sans signature ni diffusion automatique.':'Document client — approbation interne distincte de la décision client ; aucune signature ni diffusion automatique.',
   filters:{...config.filters,Statut:'PTF approuvée en interne','Événement client':proposal.clientEventType?`${proposal.isFixture?'Fixture QA · ':''}${proposal.clientEventType==='ACCEPTED'?'Acceptation constatée':proposal.clientEventType==='TRANSMITTED'?'Remise constatée':'Refus constaté'} · ${proposal.clientEventId}`:'Non constaté'},
   chapters:ptfChapters.map(chapter=>({title:chapter.title,summary:chapter.fields.map(field=>`${field.label} : ${identity[field.key]??proposal.content[field.key]??'Non renseigné'}`)})),
  };
 }
 return config;
}
