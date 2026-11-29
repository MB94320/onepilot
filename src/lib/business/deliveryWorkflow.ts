export type DeliveryWorkflowOperation='DELIVERY_POLICY'|'SEND_DELIVERABLE'|'RECORD_DELIVERABLE_DECISION';
export type DeliveryWorkflowAction='configure'|'send'|'client';
type DeliveryWorkflowRow={id:string;project_id:string;canConfigure:boolean;canSend:boolean;canRecordClientDecision:boolean};
export type DeliveryWorkflowCommand=(operation:DeliveryWorkflowOperation,target:string,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;

export const deliveryWorkflowOperations:Record<DeliveryWorkflowAction,DeliveryWorkflowOperation>={
 configure:'DELIVERY_POLICY',send:'SEND_DELIVERABLE',client:'RECORD_DELIVERABLE_DECISION',
};

export function deliveryWorkflowActions(row:DeliveryWorkflowRow){
 const actions:DeliveryWorkflowAction[]=[];
 if(row.canConfigure===true)actions.push('configure');
 if(row.canSend===true)actions.push('send');
 if(row.canRecordClientDecision===true)actions.push('client');
 return actions;
}

export async function runDeliveryWorkflow(
 action:DeliveryWorkflowAction,target:Pick<DeliveryWorkflowRow,'id'|'project_id'>,rows:readonly DeliveryWorkflowRow[],
 ready:boolean,inFlight:{current:boolean},command:DeliveryWorkflowCommand,payload:Record<string,unknown>,reason:string,
){
 if(inFlight.current)throw Error('DELIVERY_COMMAND_PENDING');
 const matches=rows.filter(row=>row.id===target.id&&row.project_id===target.project_id);
 if(!ready||matches.length!==1||!deliveryWorkflowActions(matches[0]).includes(action))throw Error('DELIVERY_ACTION_UNAVAILABLE');
 inFlight.current=true;
 try{
  await command(deliveryWorkflowOperations[action],target.id,payload,reason.trim());
 }finally{inFlight.current=false;}
}

const errors:Record<string,readonly [string,string]>={
 DELIVERY_ACTION_UNAVAILABLE:['Le livrable ou cette action n’est plus disponible. Actualisez les contrôles.','The deliverable or this action is no longer available. Refresh the controls.'],
 DELIVERY_COMMAND_PENDING:['Un enregistrement est en cours.','A save is already in progress.'],
 DELIVERY_NOT_TRANSMITTED:['Constatez la transmission avant la décision client.','Record delivery before recording the client decision.'],
 IMMUTABLE_CLIENT_DECISION:['La décision client est déjà figée.','The client decision is already locked.'],
 DELIVERY_NOT_APPROVED:['Les contrôles internes requis ne sont pas validés.','The required internal checks have not been approved.'],
 DELIVERY_SIMPLE_NOT_ALLOWED:['Le mode simple exige un dossier interne éligible et le propriétaire habilité en AAL2.','Simple mode requires an eligible internal deliverable and the authorized owner in AAL2.'],
 DELIVERY_SIMPLE_INTERNAL_ONLY:['L’autocontrôle simple est réservé à la validation interne.','Simple self-approval is limited to internal validation.'],
 DELIVERY_POLICY_REQUIRED:['Configurez les contrôles du livrable.','Configure the deliverable checks.'],
 PROJECT_GATE_NOT_READY:['Complétez les revues et les contrôles Projet requis.','Complete the required Project reviews and checks.'],
 CLIENT_TRANSMISSION_EVIDENCE_REQUIRED:['Renseignez la preuve de transmission.','Enter the delivery evidence reference.'],
 CLIENT_EVIDENCE_REQUIRED:['Renseignez la preuve de décision client.','Enter the client decision evidence reference.'],
 VALIDATION_ERROR:['Vérifiez les champs requis et la date de décision.','Review the required fields and the client decision date.'],
 IDENTITY_UNCONFIRMED:['Enregistrement non confirmé. Réessayez depuis ce formulaire.','The save could not be confirmed. Retry from this form.'],
};

export function deliveryWorkflowError(value:unknown,english:boolean){
 const code=value instanceof Error?'code' in value&&typeof value.code==='string'?value.code:value.message:'';
 const copy=Object.hasOwn(errors,code)?errors[code]:
  ['TENANT_DENIED','ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED','FORBIDDEN','SEGREGATION_DENIED'].includes(code)
   ?['Vos droits ne permettent pas cette action sur ce livrable.','Your permissions do not allow this action on this deliverable.']
   :errors.IDENTITY_UNCONFIRMED;
 return copy[english?1:0];
}
