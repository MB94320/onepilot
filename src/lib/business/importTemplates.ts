/** Versioned template schemas. Preview is pure: no client-side DB write or guessed mapping. */
export type ImportField=Readonly<{key:string;label:string;type:'text'|'decimal'|'date'|'email'|'enum'|'id';required?:boolean;values?:readonly string[];unit?:string;computed?:boolean}>;
export type ImportTemplate=Readonly<{key:string;label:string;version:number;dataRow:number;fields:readonly ImportField[]}>;
const text=(key:string,label:string,required=false):ImportField=>({key,label,type:'text',required});
const id=(key:string,label:string,required=false):ImportField=>({key,label,type:'id',required});
const num=(key:string,label:string,unit?:string,computed=false):ImportField=>({key,label,type:'decimal',unit,computed});
const date=(key:string,label:string):ImportField=>({key,label,type:'date'});
const costing=[id('id','ID ligne'),text('lot','Lot',true),text('subLot','Sous-lot'),text('designation','Désignation',true),text('description','Description'),{key:'costType',label:'Type de coût',type:'enum',required:true,values:['ACHAT','MATIERE','RESSOURCE_INTERNE','PRESTATION','SOUS_TRAITANCE','FREELANCE','LICENCE','OUTIL','DEPLACEMENT','LOGISTIQUE','FRAIS_DIRECTS','PROVISION_RISQUE','AUTRE']} as ImportField,id('vendorId','Fournisseur / prestataire'),text('unit','Unité',true),{...num('quantity','Quantité'),required:true},{...num('unitCost','Coût unitaire HT','devise'),required:true},num('costTotal','Coût total HT','devise',true),{...num('unitSalePrice','PU vente HT','devise'),required:true},num('saleTotal','Vente totale HT','devise',true),num('margin','Marge €','devise',true),num('marginPercent','Marge %','%',true),text('reference','Référence'),text('comment','Commentaire')];
const defs:readonly [string,string,readonly ImportField[]][]=[
 ['ORGANIZATIONS','Organisations',[id('id','ID organisation'),text('legalName','Raison sociale',true),text('tradeName','Nom commercial'),text('roles','Types (codes séparés par virgule)'),{key:'email',label:'E-mail',type:'email'},text('phone','Téléphone'),text('street','Adresse'),text('postalCode','Code postal'),text('city','Ville'),text('region','Région'),text('country','Pays ISO')]],
 ['CONTACTS','Contacts',[id('id','ID contact'),text('displayName','Nom affiché',true),id('organizationId','ID organisation'),text('jobTitle','Fonction'),{key:'email',label:'E-mail',type:'email'},text('phone','Téléphone')]],
 ['OPPORTUNITIES','Opportunités',[id('id','ID opportunité'),text('title','Titre',true),id('clientId','ID organisation',true),text('description','Description'),num('amount','CA estimé HT','devise'),num('estimatedCost','Coût estimé HT','devise'),num('probability','Probabilité','%'),date('closeDate','Clôture attendue'),text('currency','Devise ISO',true)]],
 ['TECHNICAL','Fiche technique',costing],['COSTING','Chiffrage',costing],
 ['QUOTE','Devis',[id('id','ID document'),id('opportunityId','ID opportunité',true),id('clientId','ID organisation',true),text('title','Titre',true),text('currency','Devise ISO',true),num('amount','Montant HT','devise'),date('issuedOn','Date'),date('validUntil','Validité'),text('scope','Périmètre'),text('paymentTerms','Conditions paiement')]],
 ['ORDER','Commande',[id('id','ID ligne'),text('lot','Lot',true),text('designation','Désignation',true),text('reference','Référence'),{...num('quantity','Quantité'),required:true},{...num('unitPrice','PU commandé HT','devise'),required:true},num('amount','Montant HT','devise',true),date('dueDate','Date'),id('deliverableId','ID livrable'),id('milestoneId','ID jalon'),text('status','Statut'),text('comment','Commentaire')]],
 ['DELIVERABLE','Livrables',[id('id','ID livrable'),id('projectId','ID projet',true),text('name','Désignation',true),date('dueDate','Échéance'),text('description','Description'),id('ownerId','ID responsable'),text('evidenceReference','Référence preuve')]],
 ['ACTIONS','Actions',[id('id','ID action'),id('projectId','ID projet',true),text('title','Titre',true),id('ownerId','ID responsable'),date('dueDate','Échéance'),text('status','Statut'),text('comment','Commentaire')]],
 ['RISK','Risques',[id('id','ID risque'),id('projectId','ID projet',true),text('title','Risque',true),text('description','Description'),num('probability','Probabilité'),num('impact','Impact'),text('mitigation','Réponse'),id('ownerId','ID responsable')]],
 ['WBS','WBS',[id('id','ID nœud'),id('projectId','ID projet',true),id('parentId','ID parent'),text('code','Code WBS'),text('name','Désignation',true),{key:'kind',label:'Type',type:'enum',required:true,values:['PROJECT','LOT','WORK_PACKAGE','ACTIVITY','DELIVERABLE']}]],
 ['PLANNING','Planning',[id('id','ID tâche'),id('projectId','ID projet',true),id('workPackageId','ID Work Package'),text('name','Tâche',true),date('startDate','Début'),date('endDate','Fin'),num('duration','Durée','jours ouvrés'),text('dependencies','Dépendances (IDs)'),text('calendarId','Calendrier métier')]],
];
export const ImportTemplateRegistry:readonly ImportTemplate[]=defs.map(([key,label,fields])=>({key,label,version:1,dataRow:9,fields}));
export type PreviewCell={key:string;value:string;state:'CONFIRMED'|'TO_REVIEW'|'UNMAPPED'|'INVALID';error?:string};
export type ImportPreview=Readonly<{templateKey:string;templateVersion:number;tenantId:string;sourceReference:string;rows:readonly {row:number;cells:readonly PreviewCell[]}[];errors:readonly string[];readyForConfirmation:boolean;status:'PREVIEW'}>;
const forbiddenKeys=new Set(['tenant_id','tenantId','organization_id','user_id','actorId','authority_source']);
export function previewImport(template:ImportTemplate,input:{headers:readonly string[];rows:readonly (readonly unknown[])[];mapping:Readonly<Record<string,string>>;templateVersion:number;sourceReference:string;sourceDataRow?:number},resolvedTenant:string):ImportPreview{
 if(!resolvedTenant||!input.sourceReference.trim())throw Error('IMPORT_CONTEXT_REQUIRED');
 if(input.rows.length>1000||input.headers.length>100||new Set(input.headers).size!==input.headers.length||input.rows.some(r=>r.length>input.headers.length))throw Error('IMPORT_SIZE_OR_HEADERS_INVALID');
 const errors:string[]=[];
 const firstDataRow=input.sourceDataRow??template.dataRow;if(!Number.isInteger(firstDataRow)||firstDataRow<1||firstDataRow>100000)throw Error('IMPORT_SOURCE_ROW_INVALID');
 if(input.templateVersion!==template.version)errors.push('Version du modèle incompatible.');
 if(input.headers.some(h=>forbiddenKeys.has(h))||Object.values(input.mapping).some(k=>forbiddenKeys.has(k)))errors.push('Le tenant et l’acteur ne peuvent pas provenir du fichier.');
 const mappedKeys=Object.values(input.mapping).filter(Boolean);
 if(new Set(mappedKeys).size!==mappedKeys.length)errors.push('Plusieurs colonnes ciblent le même champ.');
 for(const [header,key]of Object.entries(input.mapping))if(key&&(!input.headers.includes(header)||!template.fields.some(f=>f.key===key)))errors.push(`Mapping inconnu : ${header}.`);
 for(const f of template.fields)if(f.required&&!mappedKeys.includes(f.key))errors.push(`Colonne obligatoire manquante : ${f.label}.`);
 const seen=new Set<string>();
 const rows=input.rows.map((row,i)=>({row,i})).filter(({row})=>row.some(v=>v!==null&&v!==undefined&&String(v).trim()!=='' )).map(({row,i})=>{
  const cells:PreviewCell[]=input.headers.map((h,j)=>{
   const key=input.mapping[h]??'',f=template.fields.find(f=>f.key===key),value=row[j]===null||row[j]===undefined?'':String(row[j]).trim();
   if(!f)return {key:h,value,state:'UNMAPPED'};
   if(f.computed)return {key,value,state:'TO_REVIEW',error:'Calcul recalculé côté serveur, jamais importé comme vérité.'};
   let error:string|undefined;
   if(f.required&&!value)error='Champ obligatoire.';
   else if(value&&f.type==='decimal'&&(!/^\d+(?:\.\d+)?$/.test(value)||!Number.isFinite(Number(value))))error='Nombre positif attendu, séparateur décimal point.';
   else if(value&&f.type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))error='Date ISO valide attendue.';
   else if(value&&f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))error='E-mail invalide.';
   else if(value&&f.type==='enum'&&!f.values?.includes(value))error='Valeur non reconnue.';
   else if(value&&f.type==='id'&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))error='Identifiant explicite valide attendu, pas un nom.';
   return {key,value,state:error?'INVALID':f.type==='id'&&value?'TO_REVIEW':'CONFIRMED',...(error?{error}:{})};
  });
  const identity=cells.find(c=>c.key==='id')?.value;const signature=identity||JSON.stringify(row);
  if(seen.has(signature)){errors.push(`Ligne dupliquée : ${firstDataRow+i}.`);}seen.add(signature);
  return {row:firstDataRow+i,cells};
 });
 // Required reference checks, confirmation and canonical commands belong to the server.
 return {templateKey:template.key,templateVersion:template.version,tenantId:resolvedTenant,sourceReference:input.sourceReference,rows,errors,readyForConfirmation:rows.length>0&&!errors.length&&rows.every(r=>r.cells.every(c=>c.state==='CONFIRMED'||template.fields.find(f=>f.key===c.key)?.computed)),status:'PREVIEW'};
}
export const DocumentImportContract={kinds:['CSV','XLSX','PDF_TEXT','PDF_SCANNED'],states:['CONFIRMED','TO_REVIEW','UNMAPPED','INVALID'],steps:['READ','MAP','PREVIEW','VALIDATE_REFERENCES_SERVER','CONFIRM','CANONICAL_COMMAND','AUDIT'],pdfExtractionAvailable:false,writeAvailable:true,writeTemplates:['ORGANIZATIONS','CONTACTS','OPPORTUNITIES'],confirmationLimit:100,traceability:['source_reference','source_hash','template_version','import_batch_id','actor','tenant','target_id','result']} as const;
