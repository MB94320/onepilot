import {ptfBusinessErrors,ptfChapters,type PtfChapter} from './ptf.ts';
import {formatP6Number} from '../p6-ui/formatters.ts';

type ChapterText=readonly [title:string,purpose:string,source:string];
const englishChapters:Record<string,ChapterText>={
 identification:['Identification','Identify the proposal and its version using confirmed sign-offs.','References, dates and actors recorded by the server.'],
 context:['Purpose and context','Tie the proposal to the client’s need and keep commitments within scope.','Opportunity and confirmed client need.'],
 references:['References','Make commitments verifiable against identified references.','Authorized client and presales documents.'],
 technical:['Technical proposal','Describe a feasible solution, its deliverables and its boundaries.','Client requirements and costing scope.'],
 organization:['Organization','Clarify responsibilities and decision channels.','Confirmed contacts and responsibilities.'],
 resources:['Resources and skills','Distinguish resource needs, available capacity and actual assignments.','Case requirements, skills catalogue and costing.'],
 planning:['Schedule','Explicitly describe dates, dependencies and delivery commitments.','Confirmed presales schedule and client conditions.'],
 quality:['Quality','Define checks and acceptance before work starts.','Quality requirements and applicable arrangements.'],
 management:['Project management','Use the project’s established follow-up and change-control process.','Project process and governance agreements.'],
 financial:['Financial proposal','Present the client price. Internal costs and margins are confidential.','Quote and authorized sales lines from the costing.'],
 conditions:['Terms and limitations','Make commitments explicit and distinguish internal risks from client information.','Confirmed contract terms and quote validity.'],
};

type FieldText=readonly [label:string,what:string,example:string];
const englishFields:Record<string,FieldText>={
 reference:['Reference','Canonical reference from the parent quote.','Reference of the linked quote.'],
 client:['Client','Canonical organization on the quote.','Authorized organization.'],
 opportunity:['Opportunity','Opportunity already linked to the quote.','Opportunity from the case.'],
 version:['Version','Version number assigned by the system.','V1, then V2.'],
 date:['Date','Actual creation date of this version.','Recorded date.'],
 author:['Author','Person who created this version.','Author’s identifier.'],
 verifier:['Reviewer','Person who validated the version, once recorded.','Empty until validation.'],
 approver:['Approver','Person who approved the version, once recorded.','Empty until approval.'],
 version_history:['Version history','Recorded versions and their reasons.','V2 with a revised scope.'],
 object:['Proposal purpose','Summarize the service proposed.','Produce the deliverables defined in the scope.'],
 context:['Context','Describe the observed situation and known facts.','Client project and known constraints.'],
 customer_need:['Client need','Describe the stated need and its source.','Need confirmed in the specification.'],
 objectives:['Objectives','Define the measurable results expected.','Deliverables accepted against agreed criteria.'],
 scope:['Scope','Define what is included.','Relevant work packages and deliverables.'],
 applicable_documents:['Applicable documents','List each applicable document with its reference and version.','Specification reference and version.'],
 customer_documents:['Client documents','Identify the information supplied by the client.','Data received and associated versions.'],
 reference_documents:['Reference documents','List useful references.','Applicable technical reference.'],
 standards:['Standards','Identify the standards that apply to this proposal.','Confirmed standard and edition, or reason it is inapplicable.'],
 document_assumptions:['Document assumptions','Describe missing information and its impact.','Input expected before the relevant phase.'],
 understanding:['Understanding of the need','Restate the requirements and constraints.','Requirement linked to a deliverable.'],
 solution:['Solution and approach','Present the selected method and solution.','Work packages with staged validation.'],
 detailed_scope:['Detailed scope','Describe what is included in each package.','Package with activities and expected result.'],
 work_packages:['Work packages and items','List each work package and its identifier.','Package A for preparation, package B for execution.'],
 activities:['Activities','Describe the activities planned.','Collection, execution and verification.'],
 inputs:['Inputs','Identify required data and prerequisites.','Validated inputs and their availability date.'],
 work:['Work','Specify the work actually proposed.','Work assigned to the relevant package.'],
 deliverables:['Deliverables','Define each deliverable, its format and criteria.','Deliverable, format, version and recipient.'],
 volume:['Volume','Specify quantities with units.','Number of deliverables or hours, as applicable.'],
 technical_assumptions:['Technical assumptions','Describe the technical assumptions to confirm.','Assumption and impact if it proves false.'],
 technical_exclusions:['Technical exclusions','State what is outside the proposal.','Service outside scope, to be confirmed.'],
 project_organization:['Project organization','Describe the intended organization.','Lead, team and points of contact.'],
 roles:['Roles','Define the roles required and confirm any assignments separately.','Steering, delivery and verification.'],
 p6one_contacts:['P6ONE contacts','List the authorized contacts for the case.','Authorized name and role.'],
 customer_contacts:['Client contacts','List the relevant authorized client contacts.','Client contact and role.'],
 responsibilities:['Responsibilities','Identify who executes, reviews and approves.','Confirmed responsibility matrix.'],
 governance:['Governance','Describe the decision bodies and their decisions.','Review and decision level.'],
 communication:['Communication','Describe how information will be shared.','Agreed channel and recipients.'],
 profiles:['Profiles','Describe the profiles needed. Pay information is confidential.','Profile and level required.'],
 skills:['Skills','Specify the skills and levels required.','Skill, level and capacity need.'],
 load:['Workload','Specify workload with unit and period.','Hours or days by phase.'],
 means:['Tools and equipment','List the tools and equipment needed and available.','Confirmed tool, equipment or environment.'],
 subcontracting:['Subcontracting, if applicable','Specify the subcontracted scope and conditions.','Approved service and supplier, where applicable.'],
 start:['Start','State the actual start date or condition.','Upon receipt of approved inputs.'],
 duration:['Duration','Specify the duration and unit.','Duration in days or months, as appropriate.'],
 phases:['Phases','Describe the phases in sequence.','Preparation, execution and validation.'],
 milestones:['Milestones','List milestones, dates and criteria.','Validation milestone and confirmed date.'],
 deliveries:['Deliveries','Link deliverables to their deadlines.','Package, deliverable and committed date.'],
 dependencies:['Dependencies','Describe internal and client dependencies.','Input required before the phase starts.'],
 controls:['Checks','Describe planned checks and supporting evidence.','Self-check then peer check, according to policy.'],
 validation:['Validation','Define how validation is performed.','Validator and required evidence.'],
 acceptance_criteria:['Acceptance criteria','Define verifiable criteria for each deliverable.','Criterion, check and evidence of conformity.'],
 quality_arrangements:['Quality arrangements','Specify the applicable quality arrangements.','Confirmed quality framework.'],
 reviews:['Reviews','Describe the required reviews.','Review and completion criteria.'],
 traceability:['Traceability','Define the links between requirements, work and evidence.','Requirement linked to a deliverable and its check.'],
 steering:['Governance and oversight','Describe how the project is governed.','Accountable lead and progress reviews.'],
 reporting:['Reporting','Specify the content, recipients and agreed frequency.','Progress summary as agreed.'],
 management_planning:['Schedule monitoring','Describe how the schedule is monitored.','Tracked milestones and alert mechanism.'],
 actions:['Actions','Describe how project actions will be monitored.','Owner, due date and evidence of closure.'],
 management_risks:['Risks','Present risks intended for the client.','Shared risk and agreed response.'],
 meetings:['Meetings','Specify the meetings required.','Purpose, participants and agreed frequency.'],
 escalation:['Escalation','Define the escalation process.','Decision maker and reason for escalation.'],
 changes:['Changes','Describe how change requests are controlled.','Request, impact and approval before commitment.'],
 price_type:['Pricing type','Specify the pricing arrangement actually offered.','Fixed price or unit price, as agreed.'],
 financial_items:['Sales items','List the items offered to the client.','Item description and sale price.'],
 quantities:['Quantities','Specify quantities and sales units.','Quantity and unit for each item.'],
 amount:['Amount','Canonical amount from the quote.','Actual quote amount.'],
 discounts:['Discounts','Specify the discounts actually agreed.','Approved discount or confirmed absence of discount.'],
 currency:['Currency','Canonical currency from the quote.','Actual quote currency.'],
 payment_schedule:['Payment schedule','Describe the schedule actually agreed.','Agreed event, date and amount.'],
 payment_terms:['Payment terms','Specify the actual payment terms.','Terms from the sales case.'],
 validity:['Validity','Canonical validity date from the quote, when supplied.','Empty if no date was provided.'],
 limits:['Limitations','Specify the limits of the service.','Explicit limitation and consequence.'],
 exclusions:['Exclusions','Restate the contractual exclusions.','Service explicitly excluded.'],
 warranties:['Warranties','Describe the warranties already agreed.','Contractually agreed warranty.'],
 customer_risks:['Shared risks','Present risks intended for the client.','Shared risk and mitigation.'],
 confidentiality:['Confidentiality','Specify the agreed arrangements.','Classification and authorized recipients.'],
 intellectual_property:['Intellectual property','Specify the applicable provisions.','Rights agreed in the contract.'],
 clauses:['Relevant clauses','Identify the approved clauses that apply.','Reference and version of the applicable text.'],
};

const linkedObjectNames:Record<string,readonly [fr:string,en:string]>={
 ACCEPTANCE:['Acceptation','Acceptance'],ACTION:['Action','Action'],ASSIGNMENT:['Affectation','Assignment'],
 CONTACT:['Contact','Contact'],CONTRACT:['Contrat','Contract'],COSTING:['Chiffrage','Costing'],
 DELIVERABLE:['Livrable','Deliverable'],DOCUMENT:['Document','Document'],MILESTONE:['Jalon','Milestone'],
 OPPORTUNITY:['Opportunité','Opportunity'],PLANNING:['Planning','Schedule'],PROJECT:['Projet','Project'],
 PTF:['Proposition technique et financière','Technical and financial proposal'],QUALITY:['Qualité','Quality'],
 QUOTE:['Devis','Quote'],RACI:['Matrice RACI','RACI matrix'],REQUIREMENT:['Exigence','Requirement'],
 RESOURCE:['Ressource','Resource'],RESOURCE_NEED:['Besoin de ressources','Resource need'],
 REVIEW:['Revue','Review'],RISK:['Risque','Risk'],SKILL:['Compétence','Skill'],
};

function localizeChapters(english:boolean):readonly PtfChapter[]{
 return ptfChapters.map(chapter=>{
  const translation=english?englishChapters[chapter.id]:undefined;
  const title=translation?.[0]??chapter.title,purpose=translation?.[1]??chapter.purpose;
  return {...chapter,title,purpose,fields:chapter.fields.map(field=>{
   const [label,what,example]=english?(englishFields[field.key]??[field.label,field.what,field.example]):[field.label,field.what,field.example];
   return {...field,label,what,example,why:translation?.[1]??field.why,source:translation?.[2]??field.source,linkedObject:field.linkedObject.split(' / ').map(key=>linkedObjectNames[key]?.[english?1:0]??key).join(' / ')};
  })};
 });
}
const localizedChapters={FR:localizeChapters(false),EN:localizeChapters(true)};
export const getPtfEditorChapters=(language:string)=>localizedChapters[language==='EN'?'EN':'FR'];

function formatSnapshotQuantity(value:string,locale:'fr'|'en',fallback:string){
 const quantity=/^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(value);
 if(!quantity)return fallback;
 const fraction=quantity[2];
 const whole=formatP6Number(Number(quantity[1]),{locale});
 return fraction?whole+formatP6Number(Number(`0.${fraction}`),{locale,precision:fraction.length}).slice(1):whole;
}

const fr={
 actions:{CREATE_PTF:'Créer la PTF',CREATE_PTF_VERSION:'Créer une nouvelle version',SUBMIT_PTF:'Soumettre pour validation',VALIDATE_PTF:'Valider',APPROVE_PTF:'Approuver'},
 createVersion:'La nouvelle version reprend le contenu précédent dans un brouillon et capture les sources courantes. Les validations et les approbations restent attachées à leur version.',
 create:'La PTF est rattachée à ce devis. Son préremplissage utilise les données disponibles dans le dossier.',
 transition:'Cette action fige le contenu enregistré et conserve l’acteur, la date, le motif et le snapshot.',
 intro:'Onze chapitres guidés. Les signatures proviennent des décisions enregistrées. Adaptez les exemples au dossier. Le PDF et le Gate 2 disposent de leurs propres actions.',
 stale:'Sources modifiées. Créez une nouvelle version.',edit:'Modifier la version',reason:'Motif',reasonRequired:'Renseignez un motif pour enregistrer cette action.',
 save:'Enregistrer le brouillon',empty:'Aucune PTF',emptyDetail:'Créez une proposition à partir du devis autorisé et de ses lignes de vente.',
 notEntered:'Non renseigné',notCreated:'Non créée',required:'Obligatoire à la soumission.',optional:'Facultatif selon le dossier.',
 help:(label:string)=>`Aide · ${label}`,why:'Pourquoi',example:'Exemple à adapter',source:'Source possible',linkedObject:'Objet lié',
 salesLines:'Postes de vente du snapshot',lot:'Lot',designation:'Désignation',quantity:'Quantité',unitPrice:(currency:string)=>`Prix unitaire (${currency})`,
 quantityValue:(value:string)=>formatSnapshotQuantity(value,'fr','Non renseigné'),
 missing:(count:string,single:boolean)=>`Il reste ${count} ${single?'champ obligatoire':'champs obligatoires'} à renseigner avant la soumission. Vous pouvez enregistrer le brouillon.`,
 ready:'Tous les champs obligatoires sont renseignés. Enregistrez le brouillon avant de soumettre la version.',
 error:'L’action n’a pas été confirmée. Votre saisie reste ouverte pour vérification.',
 denied:'Votre accès actuel ne permet pas cette action sur la proposition.',
};
const en:typeof fr={
 actions:{CREATE_PTF:'Create proposal',CREATE_PTF_VERSION:'Create a new version',SUBMIT_PTF:'Submit for validation',VALIDATE_PTF:'Validate',APPROVE_PTF:'Approve'},
 createVersion:'The new draft copies the previous content and captures current sources. Validation and approval records stay with their original version.',
 create:'The proposal is linked to this quote. It is prefilled from the available case data.',
 transition:'This action locks the saved content and records the actor, date, reason and snapshot.',
 intro:'Eleven guided chapters. Sign-offs come from recorded decisions. Adapt the examples to the case. The PDF and Gate 2 have their own actions.',
 stale:'Sources have changed. Create a new version.',edit:'Edit version',reason:'Reason',reasonRequired:'Enter a reason to save this action.',
 save:'Save draft',empty:'No proposal',emptyDetail:'Create a proposal from the authorized quote and its sales lines.',
 notEntered:'Not entered',notCreated:'Not created',required:'Required for submission.',optional:'Optional if applicable.',
 help:label=>`Help · ${label}`,why:'Why',example:'Example to adapt',source:'Potential source',linkedObject:'Related record',
 salesLines:'Snapshot sales items',lot:'Work package',designation:'Description',quantity:'Quantity',unitPrice:currency=>`Unit price (${currency})`,
 quantityValue:value=>formatSnapshotQuantity(value,'en','Not entered'),
 missing:(count,single)=>`${count} required ${single?'field is':'fields are'} still missing for submission. You can save the draft.`,
 ready:'All required fields are filled in. Save the draft before submitting this version.',
 error:'The action was not confirmed. Your input remains open for review.',
 denied:'Your current access does not allow this action on the proposal.',
};
export const getPtfEditorCopy=(language:string)=>language==='EN'?en:fr;

const englishErrors:Record<string,string>={
 PTF_EXISTS_USE_REVISION:'A proposal already exists. Create a new version from that proposal.',
 PTF_STALE_REVISION:'This version has changed since you opened it. Reload it before editing.',
 PTF_IMMUTABLE_CREATE_VERSION:'This proposal is locked. Create a new version to make changes.',
 INVALID_PTF_CONTENT:'Check the proposal fields. Identity, prices and sign-offs come from the recorded sources.',
 PTF_INCOMPLETE:'Fill in the required fields before submitting the proposal.',
 PTF_INVALID_TRANSITION:'This action is unavailable for the current proposal status.',
 PTF_STALE_SOURCE:'The quote or costing has changed, or the costing is unpublished. Create a new version using the current case.',
};
const deniedCodes=['TENANT_DENIED','ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED','FORBIDDEN'];
export function ptfEditorError(error:unknown,language:string){
 const copy=getPtfEditorCopy(language);
 const code=error instanceof Error&&'code' in error&&typeof error.code==='string'?error.code:'';
 if(deniedCodes.includes(code))return copy.denied;
 const messages=language==='EN'?englishErrors:ptfBusinessErrors;
 return Object.hasOwn(messages,code)?messages[code]:copy.error;
}
