import {semanticEntry} from './taxonomies.ts';
import type {P6Locale} from '../p6-ui/formatters.ts';
/** Shared outward labels for the canonical document catalogue. Unknown codes
 * stay neutral; approval is not proof of currency, availability or conformity. */
const statuses: Record<string, string> = {
  draft: 'Brouillon', review: 'En revue', pending: 'En attente',
  approved: 'Approuvé', published: 'Publié', active: 'Actif',
  rejected: 'Refusé', paused: 'Suspendu', archived: 'Archivé', error: 'En erreur',
};
const statusesEn: Record<string, string> = {
  draft: 'Draft', review: 'In review', pending: 'Pending',
  approved: 'Approved', published: 'Published', active: 'Active',
  rejected: 'Rejected', paused: 'Paused', archived: 'Archived', error: 'Error',
};
const categories: Record<string, string> = {
  template: 'Modèle', procedure: 'Procédure', instruction: 'Instruction',
  process: 'Processus', reference: 'Référence', record: 'Enregistrement',
  evidence: 'Preuve', report: 'Rapport', quality: 'Qualité',
};
const categoriesEn: Record<string, string> = {
  template: 'Template', procedure: 'Procedure', instruction: 'Instruction',
  process: 'Process', reference: 'Reference', record: 'Record',
  evidence: 'Evidence', report: 'Report', quality: 'Quality',
};
export function documentStatusLabel(code: string | null | undefined,locale:P6Locale='fr') {
  const labels=locale==='en'?statusesEn:statuses;
  return code ? labels[code.toLowerCase()] ?? (locale==='en'?'Unregistered status':'Statut non référencé') : locale==='en'?'Not provided':'Non renseigné';
}
/** A catalogue reference and its status do not prove a stored publication. */
export function documentCatalogueStatus(code:string|null|undefined,fileReferenced:boolean,locale:P6Locale='fr') {
 if(code?.toLowerCase()==='published')return locale==='en'?(fileReferenced?'Publication declared':'Publication without a referenced file'):(fileReferenced?'Publication déclarée':'Publication sans fichier référencé');
 return documentStatusLabel(code,locale);
}
export function documentStatusTone(code:string|null|undefined){return semanticEntry(code??'')?.tone??'neutral';}
export function documentCatalogueTone(code:string|null|undefined,fileReferenced:boolean) {
 if(code?.toLowerCase()==='published')return fileReferenced?'info':'warning';
 return documentStatusTone(code);
}
export function documentCategoryLabel(code: string | null | undefined,locale:P6Locale='fr') {
  const labels=locale==='en'?categoriesEn:categories;
  return code ? labels[code.toLowerCase()] ?? (locale==='en'?'Unregistered category':'Catégorie non référencée') : locale==='en'?'Not provided':'Non renseignée';
}
export function documentPhaseLabel(code: string | null | undefined,locale:P6Locale='fr') {
  const phases: Record<string, string> = { avv: 'Avant-vente', delivery: 'Réalisation', transverse: 'Transverse', 'avv et delivery': 'Avant-vente et réalisation', 'avv & delivery': 'Avant-vente et réalisation', launch: 'Lancement', closure: 'Clôture' };
  const phasesEn: Record<string, string> = { avv: 'Pre-sales', delivery: 'Delivery', transverse: 'Cross-functional', 'avv et delivery': 'Pre-sales and delivery', 'avv & delivery': 'Pre-sales and delivery', launch: 'Launch', closure: 'Closure' };
  const labels=locale==='en'?phasesEn:phases;
  return code ? labels[code.toLowerCase()] ?? (locale==='en'?'Unregistered phase':'Phase non référencée') : locale==='en'?'Not provided':'Non renseignée';
}

export type QualityDocument = {
  id: string; code: string; title: string; description: string | null;
  category: string | null; status: string | null; phase: string | null;
  version: string | null; fileFormat: string | null; owner: string | null;
  mandatory: boolean; fileReferenced: boolean; createdAt: string | null; updatedAt: string | null;
};
export const documentCatalogueColumns = 'id,organization_id,code,title,description,module_key,phase,category,file_format,version,status,owner_name,is_mandatory,download_url,created_at,updated_at,archived_at,ai_generation_supported';

/** The catalogue read response exposes metadata and file presence only. */
export function documentCatalogueProjection(rows:readonly Record<string,unknown>[],organizationId:string) {
 return rows.filter(row=>row.organization_id===organizationId&&!row.archived_at).map(row=>({
  id:row.id,code:row.code,title:row.title,description:row.description,module_key:row.module_key,
  phase:row.phase,category:row.category,file_format:row.file_format,version:row.version,status:row.status,
  owner_name:row.owner_name,is_mandatory:row.is_mandatory,ai_generation_supported:row.ai_generation_supported,
  created_at:row.created_at,updated_at:row.updated_at,
  fileReferenced:typeof row.download_url==='string'&&Boolean(row.download_url.trim()),
 }));
}

/** Explicit projection: never spread confidential source_reference, tags or
 * storage URLs into user read models, drawers, clipboard or exports. */
export function qualityDocumentProjection(rows: readonly Record<string, unknown>[], organizationId: string): QualityDocument[] {
  const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
  return rows.filter(row => row.organization_id === organizationId && row.module_key === 'quality' && !row.archived_at).map(row => ({
    id: String(row.id), code: text(row.code) ?? 'Sans référence', title: text(row.title) ?? 'Sans désignation',
    description: text(row.description), category: text(row.category), status: text(row.status), phase: text(row.phase),
    version: text(row.version), fileFormat: text(row.file_format), owner: text(row.owner_name),
    mandatory: row.is_mandatory === true, fileReferenced: Boolean(text(row.download_url)),
    createdAt: text(row.created_at), updatedAt: text(row.updated_at),
  }));
}
export function qualityDocumentGaps(row: QualityDocument): string[] {
  return [!row.owner && 'Responsable non renseigné', !row.version && 'Version non renseignée',
    !row.fileReferenced && (row.status?.toLowerCase()==='published'?'Publication sans fichier référencé':row.mandatory&&'Référence directe obligatoire absente du catalogue'),
    ['draft', 'review', 'pending', 'rejected', 'error', 'paused'].includes(row.status ?? '') && documentStatusLabel(row.status),
    documentStatusLabel(row.status).includes('non référencé') && 'Statut non référencé',
    !row.status && 'Statut non renseigné'].filter((value): value is string => Boolean(value));
}

export const documentCatalogueScopeDefaults={ged_q:"",ged_module:"",ged_phase:"",ged_format:""};
export const documentCatalogueWorkspaceDefaults={ged_view:"pilotage",ged_layout:"cards",ged_document:"",ged_version:"",ged_compare_version:"",ged_origin:"",ged_pulse_q:"",ged_pulse_page:"",...documentCatalogueScopeDefaults};
const documentIdentifier=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function normalizeDocumentIdentifier(value:unknown){
 const trimmed=typeof value==='string'?value.trim():'';
 return documentIdentifier.test(trimmed)?trimmed.toLowerCase():null;
}

export function normalizedDocumentSearchQuery(query:string) {
 const normalized=query.trim();
 return normalized&&normalized.length<=120&&!/[\u0000-\u001f]/.test(query)?normalized:null;
}

/** Canonical deep link to a catalogue fiche. It carries the tenant and fiche id,
 * never a storage URL or a claim that the referenced file is published. */
export function normalizeDocumentSearchPage(value:string) {
 if(!/^[1-9]\d{0,5}$/.test(value))return 1;
 return Number(value);
}

export function documentCataloguePath(organization:string,documentId?:string|null,search?:string,origin?:'pulse-search',page=1) {
 const base='/'+encodeURIComponent(organization)+'/documents/bibliotheque';
 const query=new URLSearchParams();
 if(documentId)query.set('ged_document',documentId);
 if(search)query.set('ged_q',search);
 const pulseQuery=origin&&search&&documentId?normalizedDocumentSearchQuery(search):null;
 if(origin&&pulseQuery){
  query.set('ged_origin',origin);
  query.set('ged_pulse_q',pulseQuery);
  const source=normalizeDocumentIdentifier(documentId);
  if(source)query.set('ged_pulse_search_document',source);
  if(Number.isSafeInteger(page)&&page>1&&page<=999999)query.set('ged_pulse_page',String(page));
 }
 return query.size?base+'?'+query.toString():base;
}

export type DocumentVersionRead={id:string;number:number;status:string;createdAt:string;privateFileReferenced?:true};
export type DocumentDeclaredVersionSelection=
 |{state:'none'}
 |{state:'invalid'}
 |{state:'missing';number:number}
 |{state:'confirmed';version:DocumentVersionRead};
export type DocumentVersionView="catalogue"|"quality";
export function documentVersionView(value:string|null):DocumentVersionView|null {
 return value===null||value==="catalogue"?"catalogue":value==="quality"?"quality":null;
}
export function documentVersionRequestPath(organization:string,documentId:string,view:DocumentVersionView) {
 const search=new URLSearchParams({documentId,view});
 return "/api/organizations/"+encodeURIComponent(organization)+"/documents/versions?"+search.toString();
}

/** Public version metadata. Storage locations and internal metadata are excluded. */
export function documentVersionReadProjection(rows:readonly Record<string,unknown>[],fileBound?:(versionId:string,row:Readonly<Record<string,unknown>>)=>boolean):DocumentVersionRead[] {
 const numbers=new Set<number>();
 const ids=new Set<string>();
 return rows.map(row=>{
  const {id,version_number,status,created_at}=row;
  const versionId=typeof id==='string'?id.trim():'';
  const recordedAt=typeof created_at==='string'?Date.parse(created_at):Number.NaN;
  if(!versionId||ids.has(versionId)||typeof version_number!=='number'||!Number.isInteger(version_number)||version_number<1
    ||numbers.has(version_number)||typeof status!=='string'||!status.trim()||typeof created_at!=='string'||!Number.isFinite(recordedAt))
   throw Error('DOCUMENT_VERSION_SOURCE_INCOMPATIBLE');
  ids.add(versionId);
  numbers.add(version_number);
  return {id:versionId,number:version_number,status:status.trim(),createdAt:created_at,...(fileBound?.(versionId,row)?{privateFileReferenced:true as const}:{})};
 });
}

/** Revalidates data read from the shared client cache and returns a new,
 * allowlisted projection. Extra storage or internal metadata is never carried
 * into the version-history component. */
export function documentVersionReadPayload(value:unknown):DocumentVersionRead[]|null {
 if(!Array.isArray(value))return null;
 const ids=new Set<string>();
 const numbers=new Set<number>();
 const versions:DocumentVersionRead[]=[];
 for(const candidate of value){
  if(!candidate||typeof candidate!=='object')return null;
  const row=candidate as Record<string,unknown>;
  const id=typeof row.id==='string'?row.id.trim():'';
  const number=row.number;
  const status=typeof row.status==='string'?row.status.trim():'';
  const createdAt=typeof row.createdAt==='string'?row.createdAt:'';
  if(!id||ids.has(id)||typeof number!=='number'||!Number.isSafeInteger(number)||number<1||numbers.has(number)
    ||!status||!createdAt||!Number.isFinite(Date.parse(createdAt)))return null;
  ids.add(id);numbers.add(number);
  versions.push({id,number,status,createdAt,...(row.privateFileReferenced===true?{privateFileReferenced:true as const}:{})});
 }
 return versions;
}

/** A catalogue version is only a declaration. It becomes selectable as an
 * exact version once one freshly read, protected register row confirms it. */
export function documentDeclaredVersionSelection(declared:unknown,versions:readonly DocumentVersionRead[]):DocumentDeclaredVersionSelection {
 const value=typeof declared==='string'?declared.trim():'';
 if(!value)return {state:'none'};
 if(!/^[1-9]\d{0,8}$/.test(value))return {state:'invalid'};
 const number=Number(value);
 const matches=versions.filter(version=>version.number===number);
 return matches.length===1?{state:'confirmed',version:matches[0]}:{state:'missing',number};
}


export const documentReviewStatuses = ['review','pending'] as const;
export type DocumentReviewEntry = {id:string;code:string;title:string;status:typeof documentReviewStatuses[number];ownerDeclared?:boolean};

/** A catalogue status is a declared fact, independent from file publication or workflow approvals. */
export function documentReviewProjection(rows:readonly Record<string,unknown>[], organizationId:string):DocumentReviewEntry[] {
 return rows.flatMap(row => {
  const {id,code,title,status}=row;
  if(row.organization_id!==organizationId||row.archived_at||typeof id!=='string'||(status!=='review'&&status!=='pending'))return [];
  return [{
   id,
   code:typeof code==='string'&&code.trim()?code:'Sans référence',
   title:typeof title==='string'&&title.trim()?title:'Sans désignation',
   status,
   ...(Object.hasOwn(row,'owner_name') ? {ownerDeclared:typeof row.owner_name==='string'&&Boolean(row.owner_name.trim())} : {}),
  }];
 });
}
