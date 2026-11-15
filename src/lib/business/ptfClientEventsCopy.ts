import {ptfClientErrors} from './ptf.ts';

const fr={
 section:'Décision client de la version PTF',
 heading:(version:number)=>`Remise et décision client · PTF V${version}`,
 scope:'L’approbation interne précède la remise. Consignez ici la remise et la décision du client avec leurs preuves. Utilisez vos canaux convenus pour envoyer et signer les documents. Une simulation QA reste sans valeur d’accord client.',
 states:{
  ACCEPTED:'Acceptée par le client',QA_ACCEPTED:'Acceptée · simulation QA',REJECTED:'Refusée par le client',
  TRANSMITTED:'Remise constatée · décision attendue',NOT_RECORDED:'Aucune remise ni décision client constatée',
 },
 events:{TRANSMITTED:'Remise au client',ACCEPTED:'Acceptation client',REJECTED:'Refus client'},
 actions:{TRANSMITTED:'Constater la remise',ACCEPTED:'Constater l’acceptation',REJECTED:'Constater le refus'},
 record:(action:string,version:number,id:string)=>`${action} · PTF V${version} · ${id}`,
 save:'Enregistrer l’événement client',
 eventDate:'Date de l’événement client',dateHelp:'La date doit être comprise entre l’approbation interne et aujourd’hui.',
 decisionHelp:'Datez la décision à partir de la remise consignée et conservez son mode réel ou QA.',
 evidenceMode:'Mode de preuve',
 modes:{DOCUMENT_REFERENCE:'Référence documentaire',EMAIL_REFERENCE:'Référence de courriel',SIGNED_REFERENCE:'Référence de document signé',QA_FIXTURE:'Simulation QA'},
 fixtureHistory:'Simulation QA · sans accord client',
 fixtureHelp:'Utilisez une référence commençant par QA- et indiquez QA dans le commentaire.',
 proof:'Référence de la preuve client',proofHelp:'Indiquez la référence d’une preuve déjà disponible.',
 comment:'Commentaire client ou contexte',reason:'Motif de l’enregistrement',reasonHelp:'Précisez pourquoi vous consignez cet événement dans l’historique.',
 history:'Historique client de la PTF',type:'Événement',date:'Date de l’événement',mode:'Preuve',reference:'Référence',actor:'Enregistré par',recorded:'Date d’enregistrement',
 empty:'Aucun événement client pour cette version',emptyDetail:'La remise et la décision client doivent être consignées sur cette version PTF. L’acceptation du devis est un événement distinct.',
 unknownMode:'Mode de preuve non renseigné',
 denied:'Votre accès actuel ne permet pas d’enregistrer cet événement client.',
 error:'L’événement n’a pas été confirmé. Votre saisie reste ouverte pour vérification.',
 validation:'Vérifiez la date, le mode de preuve, la référence, le commentaire et le motif.',
 conflict:'Cette demande a déjà été utilisée avec un contenu différent. Vérifiez l’historique avant de réessayer.',
};

const en:typeof fr={
 section:'Client decision for this proposal version',
 heading:version=>`Delivery and client decision · Proposal V${version}`,
 scope:'Internal approval comes before delivery. Record delivery and the client decision here with their evidence. Use your agreed channels to send and sign documents. A QA simulation carries no client agreement.',
 states:{
  ACCEPTED:'Accepted by the client',QA_ACCEPTED:'Accepted · QA simulation',REJECTED:'Rejected by the client',
  TRANSMITTED:'Delivery recorded · decision pending',NOT_RECORDED:'No client delivery or decision recorded',
 },
 events:{TRANSMITTED:'Delivery to the client',ACCEPTED:'Client acceptance',REJECTED:'Client rejection'},
 actions:{TRANSMITTED:'Record delivery',ACCEPTED:'Record client acceptance',REJECTED:'Record client rejection'},
 record:(action,version,id)=>`${action} · Proposal V${version} · ${id}`,
 save:'Save client event',
 eventDate:'Client event date',dateHelp:'Select a date between internal approval and today.',
 decisionHelp:'Date the decision on or after the recorded delivery. Use the same live or QA mode as that delivery.',
 evidenceMode:'Evidence type',
 modes:{DOCUMENT_REFERENCE:'Document reference',EMAIL_REFERENCE:'Email reference',SIGNED_REFERENCE:'Signed document reference',QA_FIXTURE:'QA simulation'},
 fixtureHistory:'QA simulation · no client agreement',
 fixtureHelp:'Use a reference beginning with QA- and include QA in the comment.',
 proof:'Client evidence reference',proofHelp:'Enter a reference to evidence you already have.',
 comment:'Client comment or context',reason:'Reason for recording',reasonHelp:'Explain why you are adding this event to the history.',
 history:'Proposal client history',type:'Event',date:'Event date',mode:'Evidence',reference:'Reference',actor:'Recorded by',recorded:'Recorded on',
 empty:'No client events for this version',emptyDetail:'Record delivery and the client decision on this proposal version. Acceptance of the quote is a separate event.',
 unknownMode:'Evidence type unavailable',
 denied:'Your current access does not allow you to record this client event.',
 error:'The event was not confirmed. Your input remains open for review.',
 validation:'Check the date, evidence type, reference, comment and reason.',
 conflict:'This request was already used with different content. Check the history before retrying.',
};

export type PtfClientEvidenceMode=keyof typeof fr.modes;
export const getPtfClientEventsCopy=(language:string)=>language==='EN'?en:fr;
export function ptfClientEvidenceLabel(mode:string,fixture:boolean,language:string){
 const copy=getPtfClientEventsCopy(language);
 if(fixture||mode==='QA_FIXTURE')return copy.fixtureHistory;
 return Object.hasOwn(copy.modes,mode)?copy.modes[mode as PtfClientEvidenceMode]:copy.unknownMode;
}

const englishErrors:Record<string,string>={
 PTF_CLIENT_APPROVAL_REQUIRED:'The proposal must be approved internally before you can record delivery to the client.',
 PTF_CLIENT_TRANSMISSION_REQUIRED:'Check the latest delivery for this version. The decision must use its live or QA mode and be dated on or after delivery.',
 PTF_CLIENT_DATE_INVALID:'Select a date between internal approval and today.',
 PTF_FIXTURE_LABEL_REQUIRED:'Use a reference beginning with QA- and include QA in the comment.',
};

export function ptfClientEventError(error:unknown,language:string){
 const copy=getPtfClientEventsCopy(language);
 const code=error instanceof Error&&'code' in error&&typeof error.code==='string'?error.code:'';
 if(['TENANT_DENIED','ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED','FORBIDDEN'].includes(code))return copy.denied;
 if(code==='VALIDATION_ERROR'||code==='REASON_REQUIRED')return copy.validation;
 if(code==='IDEMPOTENCY_CONFLICT')return copy.conflict;
 const messages=language==='EN'?englishErrors:ptfClientErrors;
 return Object.hasOwn(messages,code)?messages[code]:copy.error;
}
