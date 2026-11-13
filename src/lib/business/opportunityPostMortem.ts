export const postMortemFields=[['analysis','Analyse des causes'],['competitor','Concurrence connue'],['priceGap','Prix / écart commercial'],['solutionGap','Solution / écart technique'],['clientFeedback','Retour client'],['lessons','Enseignements'],['capitalization','Capitalisation / prochaine démarche']] as const;
export type OpportunityPostMortem={revision:number;state:'DRAFT'|'CLOSED';content:Record<string,string>;actionIds:string[];actorId:string;recordedAt:string};
export type PostMortemAction={id:string;code:string;title:string;status:string;priority:string;due_date:string|null;owner_employee_id:string|null;owner_name:string|null;progress_percent:number;proof_reference:string|null;updated_at:string};
export const postMortemErrors:Record<string,string>={POSTMORTEM_UNSUCCESSFUL_REQUIRED:'Le post-mortem commercial concerne une affaire perdue ou abandonnée, pas une affaire gagnée.',POSTMORTEM_STALE_REVISION:'Cette analyse a changé. Rechargez le dossier avant de modifier.',POSTMORTEM_IMMUTABLE:'L’analyse clôturée est figée ; seules les actions liées restent traitables selon vos droits.',POSTMORTEM_INCOMPLETE:'Renseignez les causes, les enseignements et la capitalisation avant de clôturer.',POSTMORTEM_CRITICAL_ACTION_OPEN:'Une action critique non clôturée, validée et prouvée bloque la clôture commerciale.'};
export function validatePostMortemPayload(payload:Record<string,unknown>){
 if(Object.keys(payload).some(key=>!['postMortem','postMortemRevision','closePostMortem','postMortemActions'].includes(key)))throw Error('VALIDATION_ERROR');
 if(!Number.isInteger(payload.postMortemRevision)||Number(payload.postMortemRevision)<0||typeof payload.closePostMortem!=='boolean')throw Error('VALIDATION_ERROR');
 const content=payload.postMortem;
 if(!content||typeof content!=='object'||Array.isArray(content))throw Error('VALIDATION_ERROR');
 if(Object.entries(content).some(([key,value])=>!postMortemFields.some(([field])=>field===key)||typeof value!=='string'||value.length>5000))throw Error('VALIDATION_ERROR');
 if(payload.closePostMortem&&['analysis','lessons','capitalization'].some(key=>!String((content as Record<string,unknown>)[key]??'').trim()))throw Error('POSTMORTEM_INCOMPLETE');
 if(!Array.isArray(payload.postMortemActions)||payload.postMortemActions.length>20)throw Error('VALIDATION_ERROR');
 return payload;
}
