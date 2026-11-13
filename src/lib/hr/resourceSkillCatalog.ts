export type ResourceSkillCatalogRecord={id:string;code?:string|null;name:string;family?:string|null;category?:string|null;description?:string|null;criticality?:string|null;chapter_code?:string|null;subchapter_code?:string|null;level_expectations?:Record<string,string>|null;level_evidence?:Record<string,string>|null;is_active?:boolean|null;archived_at?:string|null;updated_at?:string|null};
export type ResourceSkillCatalogDraft={code:string;name:string;description:string;criticality:string;is_active:boolean;classification:string;expectations:Record<string,string>;evidence:Record<string,string>};
export function resourceSkillCatalogStatus(row:{is_active?:boolean|null;archived_at?:string|null}):'active'|'inactive'|'unknown'{
 return row.is_active===false||row.archived_at?'inactive':row.is_active===true?'active':'unknown';
}

export function resourceSkillRepresentedChapterCount(rows:readonly Pick<ResourceSkillCatalogRecord,'chapter_code'|'family'>[]){
 const codes=new Set<string>(),codedLabels=new Set<string>(),historicalLabels=new Set<string>();
 for(const row of rows){
  const code=row.chapter_code?.trim().toLowerCase();
  const label=row.family?.trim().replace(/\s+/g,' ').normalize('NFC').toLocaleLowerCase('fr');
  if(code){
   codes.add(code);
   if(label)codedLabels.add(label);
  }else if(label){
   historicalLabels.add(label);
  }
 }
 return codes.size+[...historicalLabels].filter(label=>!codedLabels.has(label)).length;
}
export function resourceSkillClassification(row:ResourceSkillCatalogRecord){return row.chapter_code&&row.subchapter_code?JSON.stringify([row.chapter_code,row.subchapter_code]):'';}
export function resourceSkillCatalogDraft(row?:ResourceSkillCatalogRecord):ResourceSkillCatalogDraft {
 return {code:row?.code??'',name:row?.name??'',description:row?.description??'',criticality:row?.criticality??'standard',is_active:row?.is_active??true,classification:row?resourceSkillClassification(row):'',expectations:Object.fromEntries([0,1,2,3,4].map(n=>[String(n),row?.level_expectations?.[String(n)]??''])),evidence:Object.fromEntries([0,1,2,3,4].map(n=>[String(n),row?.level_evidence?.[String(n)]??'']))};
}
/** Only canonical catalogue fields. No person, assessment, actor, tenant or
 * permission field can be included in an editor command. Empty levels are not N0. */
export function resourceSkillCatalogValues(draft:ResourceSkillCatalogDraft,catalog:readonly ResourceSkillCatalogRecord[]){
 const code=draft.code.trim(),name=draft.name.trim();
 if(!code||code.length>100||!name||name.length>300)throw Error('Renseignez un code et un libellé valides.');
 if(!['standard','important','critical'].includes(draft.criticality))throw Error('Choisissez une criticité du référentiel.');
 const classification=draft.classification?catalog.find(row=>resourceSkillClassification(row)===draft.classification):undefined;
 if(draft.classification&&!classification)throw Error('Le classement a changé. Rechargez le catalogue.');
 const definitions=(source:Record<string,string>)=>Object.fromEntries([0,1,2,3,4].flatMap(n=>{const text=(source[String(n)]??'').trim();if(text.length>4000)throw Error('Un attendu ou une preuve dépasse 4 000 caractères.');return text?[[String(n),text]]:[];}));
 return {code,name,description:draft.description.trim()||null,criticality:draft.criticality,is_active:draft.is_active,chapter_code:classification?.chapter_code??null,subchapter_code:classification?.subchapter_code??null,family:classification?.family??null,category:classification?.category??null,level_expectations:definitions(draft.expectations),level_evidence:definitions(draft.evidence)};
}
