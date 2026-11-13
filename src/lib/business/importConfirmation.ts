import {ImportTemplateRegistry,previewImport,type ImportPreview} from './importTemplates.ts';
import type {ParsedImport} from './importReader.ts';
export const ConfirmableImportTemplates=['ORGANIZATIONS','CONTACTS','OPPORTUNITIES'] as const;
export type ImportConfirmation={templateKey:string;templateVersion:number;sourceFile:string;sourceHash:string;mapping:Record<string,string>;rows:Record<string,string>[];sourceRows:number[]};
/** Explicit create-only imports. Existing identities are never matched or overwritten. */
export function prepareImportConfirmation(parsed:ParsedImport,templateKey:string,mapping:Record<string,string>,sourceFile:string,tenantId:string):{payload:ImportConfirmation;preview:ImportPreview}{
 if(!ConfirmableImportTemplates.includes(templateKey as typeof ConfirmableImportTemplates[number]))throw Error('IMPORT_TEMPLATE_PREVIEW_ONLY');
 const template=ImportTemplateRegistry.find(t=>t.key===templateKey);if(!template)throw Error('IMPORT_INVALID');
 const preview=previewImport(template,{...parsed,mapping},tenantId);
 if(preview.errors.length||!preview.rows.length||preview.rows.length>100||preview.rows.some(r=>r.cells.some(c=>c.state==='INVALID'||c.state==='UNMAPPED')))throw Error('IMPORT_INVALID');
 if(preview.rows.some(r=>r.cells.some(c=>c.key==='id'&&c.value)))throw Error('IMPORT_CREATE_ONLY');
 const rows=preview.rows.map(r=>Object.fromEntries(r.cells.filter(c=>c.key!=='id').map(c=>[c.key,c.value])));
 const payload={templateKey,templateVersion:template.version,sourceFile:sourceFile.split(/[\\/]/).pop()!.slice(0,200),sourceHash:parsed.sourceHash,mapping,rows,sourceRows:preview.rows.map(r=>r.row)};
 if(!/^[a-f0-9]{64}$/.test(payload.sourceHash)||new TextEncoder().encode(JSON.stringify(payload)).byteLength>95000)throw Error('IMPORT_SIZE_EXCEEDED');
 return {payload,preview};
}
