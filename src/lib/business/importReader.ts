import type {ImportTemplate} from './importTemplates.ts';
export type ParsedImport={headers:string[];rows:unknown[][];sourceHash:string;templateVersion:number;sourceReference:string;sourceDataRow:number};
/** Local read only. Never executes formulas, macros, external links or canonical writes. */
export async function readImportFile(bytes:Uint8Array,fileName:string,template:ImportTemplate):Promise<ParsedImport>{
 if(!bytes.byteLength||bytes.byteLength>2*1024*1024)throw Error('Fichier vide ou supérieur à 2 Mo.');
 const isXlsx=/\.xlsx$/i.test(fileName),isCsv=/\.csv$/i.test(fileName);
 if(!isXlsx&&!isCsv)throw Error('Sélectionnez un fichier CSV ou XLSX. L’extraction PDF n’est pas disponible.');
 if(isXlsx){
  // Bound decompression before handing the ZIP to the existing spreadsheet reader.
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(data.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw Error('Classeur XLSX invalide.');
  const count=data.getUint16(end+10,true);let cursor=data.getUint32(end+16,true),expanded=0;
  if(count>300||count===65535)throw Error('Classeur trop complexe.');
  for(let i=0;i<count;i++){
   if(cursor+46>bytes.length||data.getUint32(cursor,true)!==0x02014b50)throw Error('Archive XLSX invalide.');
   const size=data.getUint32(cursor+24,true);expanded+=size;if(size>4*1024*1024||expanded>12*1024*1024)throw Error('Classeur décompressé trop volumineux.');
   cursor+=46+data.getUint16(cursor+28,true)+data.getUint16(cursor+30,true)+data.getUint16(cursor+32,true);
  }
 }
 const XLSX=await import('xlsx');
 const book=isXlsx?XLSX.read(bytes,{type:'array',sheetRows:1009,cellDates:true,cellFormula:true}):XLSX.read(new TextDecoder('utf-8',{fatal:true}).decode(bytes),{type:'string',raw:true,sheetRows:1002});
 const sheet=isXlsx?book.Sheets[template.label]:book.Sheets[book.SheetNames[0]];
 if(!sheet)throw Error(`Feuille « ${template.label} » absente du classeur.`);
 const range=XLSX.utils.decode_range(sheet['!ref']??'A1');if(range.e.c>=100||range.e.r>=(isXlsx?1008:1001))throw Error('Maximum 1 000 lignes et 100 colonnes.');
 const matrix=XLSX.utils.sheet_to_json<unknown[]>(sheet,{header:1,raw:true,defval:'',blankrows:true});
 const headerIndex=isXlsx?7:0;
 const marker=String(matrix[2]?.[0]??'');const versionMatch=isXlsx?marker.match(new RegExp(`^P6-${template.key}-V(\\d+)\\b`)):null;
 if(isXlsx&&!versionMatch)throw Error('Identifiant/version du modèle absent ou incompatible.');
 const headers=(matrix[headerIndex]??[]).map(v=>String(v).trim());if(!headers.length||headers.some(h=>!h))throw Error('En-têtes manquants ou vides.');
 if(isXlsx&&matrix.slice(28).some((r,i)=>r.some(v=>v!==null&&v!==undefined&&String(v)!=='')&&!(i===2&&['TECHNICAL','COSTING'].includes(template.key)&&r[9]==='Totaux HT'&&r.every((v,j)=>j>=9&&j<=14||v===null||v===undefined||v===''))))throw Error('Le modèle XLSX prépare 20 lignes. Utilisez un CSV pour un lot plus long ; aucune ligne supplémentaire ne sera ignorée.');
 const rows=matrix.slice(headerIndex+1,isXlsx?28:1001).map((r,i)=>r.map((v,j)=>{
  const cell=sheet[XLSX.utils.encode_cell({r:headerIndex+1+i,c:j})];
  if(cell?.f&&!template.fields.find(f=>f.key===headers[j])?.computed)throw Error('Formule interdite dans une colonne de saisie.');
  return v instanceof Date?v.toISOString().slice(0,10):v;
 }));
 const hashBuffer=await crypto.subtle.digest('SHA-256',bytes.slice().buffer);
 const sourceHash=Array.from(new Uint8Array(hashBuffer),n=>n.toString(16).padStart(2,'0')).join('');
 return {headers,rows,sourceHash,templateVersion:versionMatch?Number(versionMatch[1]):template.version,sourceReference:`${fileName} · SHA-256 ${sourceHash}`,sourceDataRow:headerIndex+2};
}
