const fr={
 registry:{quote:'Offres & devis',order:'Commandes & contrats',contract:'Contrats',all:'Documents commerciaux'},
 create:{quote:'Nouveau devis',order:'Nouvelle commande / contrat',contract:'Nouveau contrat',all:'Nouveau document commercial'},
 types:{quote:'Offre / devis',order:'Commande',contract:'Contrat'},
 description:{quote:'Préparez vos propositions, devis et dossiers techniques versionnés.',order:'Suivez les engagements reçus et leur rapprochement avec le devis.',contract:'Consultez les engagements contractuels enregistrés.',all:'Consultez les devis, commandes et contrats commerciaux.'},
 help:{why:'Suivre les engagements commerciaux de l’organisation.',contains:'Devis, commandes et contrats, avec leur référence, organisation, montant, statut et accord client.',audience:'Utilisateurs habilités dans l’organisation et le périmètre actif.',actions:'Recherchez une référence ou un titre. Ouvrez une fiche, préparez un devis ou rapprochez les lignes d’une commande. Les actions d’écriture dépendent des droits.',relations:'Le devis et sa revue précèdent l’accord client. La commande rapproche les engagements reçus du devis.'},
 quoteGuidance:'Créez un devis, puis ouvrez Fiche technique & chiffrage pour préparer les versions du chiffrage et la proposition client.',
 ptfEnabled:'La PTF guidée en onze chapitres est accessible dans les actions du devis.',ptfDisabled:'La PTF structurée en onze chapitres n’est pas encore disponible dans cet environnement.',
 orderGuidance:'Enregistrez une commande reçue ou un contrat. Le rapprochement avec le devis se trouve dans les actions de la commande.',genericGuidance:'La référence est attribuée par le serveur. Aucun envoi électronique n’est déclenché.',
 filtered:'dans le registre filtré',authorized:'dans le registre autorisé',allAuthorized:'dans l’ensemble des documents autorisés',
 fullSearch:'Référence ou titre sur tout le registre autorisé. Les filtres de colonne affinent la page affichée.',localSearch:'Le type, la recherche et les filtres affinent la page de documents chargée.',
 documentType:'Type de document',all:'Tous',empty:'Aucun résultat dans le registre',emptyLocal:'Aucun document commercial accessible',emptyDetail:'Modifiez la recherche ou le type de document.',emptyLocalDetail:'Créez un document dans l’organisation active si vous disposez des droits nécessaires.',
 readFailed:'Le registre commercial n’a pas pu être chargé. Réessayez.',writeFailed:'Le serveur n’a pas confirmé l’action. Vérifiez les données avant de réessayer.',
 detailUnavailable:'Document indisponible',detailUnavailableDescription:'La fiche demandée n’est pas disponible dans la page chargée du registre autorisé.',returnRegister:'Revenir au registre',
 reference:'Référence',type:'Type',title:'Titre',organization:'Organisation',organizationUnavailable:'Organisation indisponible',amount:'Montant',amountEur:'Montant (€)',date:'Date',issued:'Date d’émission',validUntil:'Valable jusqu’au',status:'Statut',unknownStatus:'Statut non reconnu',
 acceptance:'Accord client',accepted:'Constaté',notAccepted:'Non constaté',acceptedOn:(value:string)=>`Constaté le ${value}`,edit:'Modifier',openOpportunity:'Ouvrir l’opportunité liée',
 costing:'Fiche technique & chiffrage',ptf:'Proposition technique et financière',reconcile:'Lignes & rapprochement',recordAcceptance:'Constater l’accord client',
 detail:'Une offre revue ou acceptée est protégée. La revue et la preuve de l’accord restent dans l’audit.',selectOrganization:'Choisir une organisation autorisée',opportunity:'Opportunité liée',noOpportunity:'Sans rattachement',
 opportunityHelp:'Liste limitée aux opportunités chargées. L’accord client exige un rattachement canonique.',reason:'Motif',reasonHelp:'Obligatoire et conservé dans l’audit.',evidence:'Référence de la preuve',evidenceHelp:'Référence du document ou de la trace d’accord, sans données sensibles inutiles.',
 acceptanceHelp:(ref:string)=>`Enregistrez uniquement un accord réellement constaté sur ${ref}. Une revue d’offre GO est requise. Le document sera figé, sans signature ni envoi.`,
 statuses:{DRAFT:'Brouillon',ACTIVE:'Actif',PENDING:'En attente',SUSPENDED:'Suspendu',REVOKED:'Révoqué',ARCHIVED:'Archivé',CANCELLED:'Annulé',CLOSED:'Clôturé',EXPIRED:'Expiré',VALIDATED:'Validé',APPROVED:'Approuvé',ACCEPTED:'Accepté',REJECTED:'Refusé',SENT:'Envoyé',OPEN:'Ouvert',INACTIVE:'Inactif'},
};
const en:typeof fr={
 registry:{quote:'Offers and quotes',order:'Orders and contracts',contract:'Contracts',all:'Commercial documents'},
 create:{quote:'New quote',order:'New order or contract',contract:'New contract',all:'New commercial document'},
 types:{quote:'Offer / quote',order:'Order',contract:'Contract'},
 description:{quote:'Prepare proposals, quotes and versioned technical files.',order:'Track commitments received and reconcile them with the quote.',contract:'Review recorded contractual commitments.',all:'Review commercial quotes, orders and contracts.'},
 help:{why:'Track the organization’s commercial commitments.',contains:'Quotes, orders and contracts with their reference, organization, amount, status and customer acceptance.',audience:'Users authorized in the active organization and scope.',actions:'Search by reference or title. Open a record, prepare a quote or reconcile order lines. Write actions require the relevant permissions.',relations:'The quote and its review precede customer acceptance. Orders reconcile incoming commitments against the quote.'},
 quoteGuidance:'Create a quote, then open Technical file and costing to prepare costing versions and the customer proposal.',
 ptfEnabled:'The guided eleven-section proposal is available from the quote actions.',ptfDisabled:'The structured eleven-section proposal is unavailable in this environment.',
 orderGuidance:'Record a received order or a contract. Use the order actions to reconcile it against its quote.',genericGuidance:'The server assigns the reference. No email is sent.',
 filtered:'in the filtered register',authorized:'in the authorized register',allAuthorized:'across all authorized documents',
 fullSearch:'Reference or title across the authorized register. Column filters apply to the displayed page.',localSearch:'Type, search and filters apply to the loaded page of documents.',
 documentType:'Document type',all:'All',empty:'No results in the register',emptyLocal:'No accessible commercial documents',emptyDetail:'Change the search or document type.',emptyLocalDetail:'Create a document in the active organization if your permissions allow it.',
 readFailed:'Could not load the commercial register. Try again.',writeFailed:'The server did not confirm this action. Check the data before trying again.',
 detailUnavailable:'Document unavailable',detailUnavailableDescription:'The requested record is unavailable on the current page of the authorized register.',returnRegister:'Back to the register',
 reference:'Reference',type:'Type',title:'Title',organization:'Organization',organizationUnavailable:'Organization unavailable',amount:'Amount',amountEur:'Amount (€)',date:'Date',issued:'Issue date',validUntil:'Valid until',status:'Status',unknownStatus:'Unknown status',
 acceptance:'Customer acceptance',accepted:'Recorded',notAccepted:'Not recorded',acceptedOn:value=>`Recorded on ${value}`,edit:'Edit',openOpportunity:'Open linked opportunity',
 costing:'Technical file and costing',ptf:'Technical and financial proposal',reconcile:'Lines and reconciliation',recordAcceptance:'Record customer acceptance',
 detail:'Reviewed or accepted quotes are protected. The audit trail retains the review and evidence of acceptance.',selectOrganization:'Select an authorized organization',opportunity:'Linked opportunity',noOpportunity:'No linked opportunity',
 opportunityHelp:'The list covers the loaded opportunities. Customer acceptance requires a canonical link.',reason:'Reason',reasonHelp:'Required and retained in the audit trail.',evidence:'Evidence reference',evidenceHelp:'Reference the document or record of acceptance. Include only the information required.',
 acceptanceHelp:ref=>`Record only acceptance that has been confirmed for ${ref}. A GO quote review is required. The document will be locked without signing or sending it.`,
 statuses:{DRAFT:'Draft',ACTIVE:'Active',PENDING:'Pending',SUSPENDED:'Suspended',REVOKED:'Revoked',ARCHIVED:'Archived',CANCELLED:'Cancelled',CLOSED:'Closed',EXPIRED:'Expired',VALIDATED:'Validated',APPROVED:'Approved',ACCEPTED:'Accepted',REJECTED:'Rejected',SENT:'Sent',OPEN:'Open',INACTIVE:'Inactive'},
};
export const getCommercialDocumentsCopy=(language:string)=>language==='EN'?en:fr;
export function commercialDocumentStatus(value:string,language:string){
 const copy=getCommercialDocumentsCopy(language),key=value.toUpperCase();
 return Object.hasOwn(copy.statuses,key)?copy.statuses[key as keyof typeof copy.statuses]:copy.unknownStatus;
}
