import {CommercialTermLabels} from '@/lib/business/orders';

const termsEn:Record<keyof typeof CommercialTermLabels,string>={
 deliveryDate:'Agreed delivery date',paymentTerms:'Payment terms',deliverables:'Deliverables and acceptance criteria',quality:'Quality requirements',clauses:'Contract clauses',
};
export const commercialTermsCopy={
 FR:{title:'Conditions commerciales et livraison',guidance:'Renseignez les conditions ou justifiez leur non-applicabilité. Une condition absente sera signalée comme écart critique lors du rapprochement.',missing:'Non renseigné',fields:CommercialTermLabels},
 EN:{title:'Commercial and delivery terms',guidance:'Enter the terms or explain why they do not apply. Missing terms are flagged as a critical variance during reconciliation.',missing:'Not provided',fields:termsEn},
};
const fr={
 drawer:'Commande · Lignes et rapprochement',line:'Ligne de commande',publish:'Publier la commande',retry:'Réessayer',
 unavailable:'Commande indisponible',unavailableBody:'La commande ne peut pas être lue dans le périmètre courant.',loading:'Chargement de la commande…',
 version:'Version de commande',versionCount:(count:string,single:boolean)=>`${count} ${single?'version':'versions'}`,versionUnavailable:'Version de commande indisponible',versionUnavailableBody:'La version demandée n’a pas pu être confirmée dans le périmètre de l’historique consulté.',
 seeVersions:'Voir les versions disponibles',published:'Publiée',draft:'Brouillon',costing:'chiffrage',newer:'Versions récentes',older:'Versions précédentes',
 openPublishedConsultation:'Consulter la dernière version publiée',
 newVersion:'Nouvelle version de commande',create:'Créer le dossier de commande',empty:'Aucun dossier de commande',
 emptyBody:'Rapprochez les lignes et conditions de la commande avec un chiffrage publié du même client et de la même opportunité.',
 noEligible:'Aucune offre éligible n’est disponible pour cette commande.',origin:'Origine commerciale de la commande',
 openAvv:'Ouvrir le dossier AVV lié',openQuote:'Ouvrir le devis de cette version',reason:'Motif',
 handover:'Transfert vers Projet',openTransferredProject:'Ouvrir le projet issu de cette version',openTransferredVersion:'Ouvrir la version transférée',
 handoverUnavailable:'Aucun transfert vers un projet accessible n’a été confirmé pour cette commande.',
 publishHelp:'La publication fige les lignes et les écarts. La revue de commande et l’acceptation des écarts restent des décisions distinctes.',
 publishVersion:(version:number)=>`Publier la commande V${version}`,
 publishReason:'Indiquez le motif de publication de cette version.',
 publishUnavailable:'La possibilité de publier cette version doit être confirmée. Relisez la commande.',
 publishReadback:'Relire cette version',publishChecking:'Relecture de la version publiée…',
 publishConfirmed:'Publication confirmée',publishConfirmedBody:'La version publiée a été relue. Le GO de la revue et le transfert vers Projet restent à confirmer séparément.',
 publishUnconfirmed:'Publication à vérifier',publishUnconfirmedBody:'La publication de la version demandée reste à confirmer. Relisez cette version pour vérifier son état.',
 publishReturn:'Revenir à la commande',
 publishRefusal:{
  stale:'Une version plus récente ou déjà publiée existe. Relisez la commande avant de reprendre.',
  amount:'Vérifiez le montant de la commande et les lignes du chiffrage avant publication.',
  denied:'Votre accès actuel ne permet pas de publier cette version.',
  invalid:'Vérifiez la version de commande et le motif obligatoire.',
  costing:'Le chiffrage de référence a changé. Relisez l’offre et la commande avant de reprendre.',
  conflict:'Cette demande a déjà été enregistrée avec un autre contenu. Relisez la commande.',
 },
 referenceOffer:'Offre et chiffrage de référence',chooseOffer:'Choisir une offre autorisée et courante',
 choiceScope:'50 offres éligibles maximum. Le serveur exclut les offres périmées.',
 readingQuote:'Lecture du chiffrage sélectionné…',missingQuote:'Le chiffrage sélectionné ne peut pas être confirmé. Sélectionnez une offre accessible ou réessayez.',
 copyLines:'Reprendre les lignes de l’offre',addLine:'Ajouter une ligne de commande',
 completeDeliveryLines:'Renseignez une échéance valide et un livrable pour chaque ligne de commande.',completeDeliveryLine:(name:string)=>`Compléter la ligne ${name}`,
 orderLines:'Lignes de commande',noLines:'Aucune ligne de commande',
 noLinesBody:'Reprenez les lignes de l’offre puis renseignez les échéances, livrables, jalons et conditions réellement commandés.',
 lineOffer:'Ligne de l’offre',newLine:'Nouvelle ligne — écart de périmètre',total:'Total',totalLines:'Total des lignes',orderAmount:'Montant de la commande',notAvailable:'Non disponible',
 amountUnavailable:'Le montant enregistré de la commande est indisponible ou invalide.',
 amountCurrencyUnavailable:'La devise du chiffrage ou celle déclarée par la commande est invalide.',
 amountCurrencyMismatch:(lines:string,order:string)=>`Le chiffrage est en ${lines}, la commande en ${order}. Sélectionnez un chiffrage dans la devise de la commande.`,
 orderCurrencyMissing:'Le montant enregistré ne déclare aucune devise. Le rapprochement compare les montants numériques.',
 amountLinesUnavailable:'Renseignez des lignes valides pour rapprocher le montant.',
 amountMismatch:'Le total des lignes doit correspondre au montant enregistré.',
 amountDifference:(amount:string,above:boolean)=>above?`Le total des lignes dépasse le montant enregistré de ${amount}.`:`Le total des lignes est inférieur au montant enregistré de ${amount}.`,
 fields:{lot:'Lot',designation:'Désignation',reference:'Référence',quantity:'Quantité',unitPrice:'Prix unitaire',dueDate:'Échéance',deliverable:'Livrable',milestone:'Jalon',comment:'Commentaire',status:'Statut'},
 statuses:{PENDING:'En attente',ACTIVE:'Actif',DELIVERED:'Livré',CANCELLED:'Annulé'},
 reconcile:'Rapprochement offre / commande',varianceHelp:'Le serveur calcule les écarts et les vérifie à la publication. Un écart critique exige une dérogation autorisée et auditée avant le GO.',
 variances:'Écarts contractuels',noVariance:'Offre et commande concordantes',noVarianceBody:'Les quantités, prix, périmètre, échéances et conditions documentées sont concordants pour cette version.',
 varianceFields:{scope:'Périmètre',quantity_price:'Quantités et prix',line_delivery:'Échéances et livrables',total_price:'Montant total'},
 varianceStatuses:{MATCH:'Concordant',MINOR_VARIANCE:'Écart mineur',MAJOR_VARIANCE:'Écart majeur',CRITICAL_VARIANCE:'Écart critique'},
 comparison:'Point comparé',variance:'Écart',quote:'Offre',order:'Commande',details:'Détail',lineDetails:'Voir le détail de ligne',lineChange:'Quantité ou prix modifié',
 orderScope:'Périmètre commandé',editScope:'Périmètre et exclusions commandés',
 saveHelp:'Enregistrer crée une nouvelle version et invalide l’ancien GO. Le serveur recalcule les écarts et les totaux.',
 noPtf:'Aucune acceptation PTF versionnée n’est reliée à cette version de commande.',
 ptf:(version:string,event:string)=>`Version PTF ${version} · événement client ${event}. Consultez son historique pour connaître la provenance de cet événement.`,
 discardTitle:'Changer d’offre ?',discardBody:'Le changement efface les lignes, le périmètre et les conditions de la commande en préparation.',discardConfirm:'Changer d’offre',
 copyConfirmTitle:'Copier le contenu du devis ?',copyConfirmBody:'La copie remplace le périmètre et les conditions saisis. Elle ajoute les lignes du devis à la commande en préparation.',
};
const en:typeof fr={
 drawer:'Order · Lines and reconciliation',line:'Order line',publish:'Publish order',retry:'Retry',
 unavailable:'Order unavailable',unavailableBody:'This order could not be read in the current scope.',loading:'Loading the order…',
 version:'Order version',versionCount:(count,single)=>`${count} ${single?'version':'versions'}`,versionUnavailable:'Order version unavailable',versionUnavailableBody:'The requested version could not be confirmed in the order history checked.',
 seeVersions:'See available versions',published:'Published',draft:'Draft',costing:'costing',newer:'Newer versions',older:'Older versions',
 openPublishedConsultation:'View latest published version',
 newVersion:'New order version',create:'Create order reconciliation',empty:'No order reconciliation',
 emptyBody:'Reconcile the order lines and terms with a published costing for the same customer and opportunity.',
 noEligible:'There are no eligible quotes available for this order.',origin:'Commercial origin of the order',
 openAvv:'Open linked presales file',openQuote:'Open the quote for this order version',reason:'Reason',
 handover:'Project handover',openTransferredProject:'Open the project created from this version',openTransferredVersion:'Open the transferred version',
 handoverUnavailable:'No handover to an accessible project was confirmed for this order.',
 publishHelp:'Publishing locks the lines and variances. Order review and acceptance of variances remain separate decisions.',
 publishVersion:version=>`Publish order V${version}`,
 publishReason:'Enter the reason for publishing this version.',
 publishUnavailable:'Confirm that this version is eligible for publication by reading the order again.',
 publishReadback:'Read this version again',publishChecking:'Reading the published version…',
 publishConfirmed:'Publication confirmed',publishConfirmedBody:'The published version was read back. The order review decision and project handover require separate confirmation.',
 publishUnconfirmed:'Publication pending verification',publishUnconfirmedBody:'Publication of the requested version is unconfirmed. Read this version again to check its status.',
 publishReturn:'Back to order',
 publishRefusal:{
  stale:'A newer or already published version exists. Read the order again before continuing.',
  amount:'Check the recorded order amount against the costing lines before publishing.',
  denied:'Your current access does not allow you to publish this version.',
  invalid:'Check the order version and the required reason.',
  costing:'The reference costing has changed. Read the quote and order again before continuing.',
  conflict:'This request was already recorded with different content. Read the order again.',
 },
 referenceOffer:'Reference quote and costing',chooseOffer:'Choose a current authorized quote',
 choiceScope:'Up to 50 eligible quotes. Expired quotes are excluded by the server.',
 readingQuote:'Reading the selected costing…',missingQuote:'The selected costing could not be verified. Select an accessible quote or retry.',
 copyLines:'Copy quote lines',addLine:'Add an order line',
 completeDeliveryLines:'Enter a valid due date and a deliverable for each order line.',completeDeliveryLine:(name)=>`Complete line ${name}`,
 orderLines:'Order lines',noLines:'No order lines',
 noLinesBody:'Copy the quote lines, then enter the due dates, deliverables, milestones and terms actually ordered.',
 lineOffer:'Quote line',newLine:'New line — scope variance',total:'Total',totalLines:'Lines total',orderAmount:'Order amount',notAvailable:'Unavailable',
 amountUnavailable:'The recorded order amount is unavailable or invalid.',
 amountCurrencyUnavailable:'The costing currency or the declared order currency is invalid.',
 amountCurrencyMismatch:(lines,order)=>`The costing is in ${lines} and the order is in ${order}. Choose a costing in the order currency.`,
 orderCurrencyMissing:'The recorded order amount has no declared currency. The reconciliation compares numeric amounts.',
 amountLinesUnavailable:'Enter valid order lines to reconcile the amount.',
 amountMismatch:'The lines total must equal the recorded amount.',
 amountDifference:(amount,above)=>above?`The lines total exceeds the recorded amount by ${amount}.`:`The lines total is below the recorded amount by ${amount}.`,
 fields:{lot:'Lot',designation:'Description',reference:'Reference',quantity:'Quantity',unitPrice:'Unit price',dueDate:'Due date',deliverable:'Deliverable',milestone:'Milestone',comment:'Comment',status:'Status'},
 statuses:{PENDING:'Pending',ACTIVE:'Active',DELIVERED:'Delivered',CANCELLED:'Cancelled'},
 reconcile:'Quote and order reconciliation',varianceHelp:'The server calculates variances and checks them at publication. A critical variance requires an authorized, audited waiver before approval.',
 variances:'Contract variances',noVariance:'Quote and order match',noVarianceBody:'The quantities, prices, scope, due dates and documented terms agree for this version.',
 varianceFields:{scope:'Scope',quantity_price:'Quantities and prices',line_delivery:'Due dates and deliverables',total_price:'Total amount'},
 varianceStatuses:{MATCH:'Match',MINOR_VARIANCE:'Minor variance',MAJOR_VARIANCE:'Major variance',CRITICAL_VARIANCE:'Critical variance'},
 comparison:'Comparison',variance:'Variance',quote:'Quote',order:'Order',details:'Details',lineDetails:'See line details',lineChange:'Quantity or price changed',
 orderScope:'Order scope',editScope:'Order scope and exclusions',
 saveHelp:'Saving creates a new version and invalidates the previous approval. The server recalculates variances and totals.',
 noPtf:'No acceptance of a versioned technical and financial proposal is linked to this order version.',
 ptf:(version,event)=>`Proposal version ${version} · client event ${event}. See its history for the provenance of this event.`,
 discardTitle:'Change quote?',discardBody:'Changing the quote clears the lines, scope and terms in the order draft.',discardConfirm:'Change quote',
 copyConfirmTitle:'Copy the quote content?',copyConfirmBody:'Copying replaces the entered scope and terms. It adds the quote lines to the order draft.',
};
export const orderSheetCopy={FR:fr,EN:en};

export function orderPublishRefusal(error:unknown,language:keyof typeof orderSheetCopy){
 const code=error instanceof Error&&'code' in error?error.code:null;
 const copy=orderSheetCopy[language].publishRefusal;
 switch(code){
  case 'STALE_ORDER_VERSION':case 'IMMUTABLE_ORDER_CREATE_NEW_VERSION':return copy.stale;
  case 'ORDER_AMOUNT_MISMATCH':return copy.amount;
  case 'TENANT_DENIED':case 'ROLE_DENIED':case 'GRANT_DENIED':case 'ENTITLEMENT_DENIED':case 'FORBIDDEN':return copy.denied;
  case 'ORDER_NOT_ELIGIBLE':case 'INVALID_ORDER_VERSION':case 'INVALID_ORDER_LINE':case 'INVALID_COMMERCIAL_TERMS':
  case 'REASON_REQUIRED':case 'VALIDATION_ERROR':return copy.invalid;
  case 'STALE_ECONOMIC_DOSSIER':case 'ECONOMIC_DOSSIER_REQUIRED':case 'STALE_COSTING_VERSION':return copy.costing;
  case 'IDEMPOTENCY_CONFLICT':return copy.conflict;
  default:return null;
 }
}
