/** Source-column supplement V1 only. No assignments, people or IAM rights.
 * Sparse captured responsibilities remain authoritative, including empty cells. */
export type RaciPractice={practice:string;assignments:Readonly<Record<string,string>>};
export type RaciSnapshot={id:string;version:number;capturedAt?:string;themes:readonly {themeOrder:number;practices:readonly RaciPractice[]}[]};
const deliveryRoles=['Client','Responsable commercial','Responsable technique','Chef de projet','Contributeur'];
const avvRoles=['Client','Responsable commercial','Responsable avant-vente','Responsable technique','Chef de projet','Contributeur'];
const nearshoreRoles=['Responsable qualité — entité porteuse','Responsable commercial — entité porteuse','Responsable avant-vente — entité porteuse','Chef de projet — entité porteuse','Pilote opérationnel — entité porteuse','Direction — entité partenaire','Responsable qualité — entité partenaire','Responsable technique — entité partenaire','Pilote opérationnel — entité partenaire','Contributeur — entité partenaire'];
export function auditRaciMatrices(snapshot:RaciSnapshot,themeOrder:number){
 const theme=snapshot.themes.find(theme=>theme.themeOrder===themeOrder);if(!theme)return [];
 const isV1=snapshot.id==='QUALITY_TARGET_P6ONE_RACI'&&snapshot.version===1;
 const sections=isV1&&themeOrder===14?[
  {key:'offshore',label:'Offshore',practices:theme.practices.slice(0,2),roles:deliveryRoles},
  {key:'nearshore',label:'Nearshore',practices:theme.practices.slice(2),roles:nearshoreRoles},
 ]:[{key:'theme',label:'',practices:theme.practices,roles:isV1?(themeOrder>=19?avvRoles:deliveryRoles):[]}];
 return sections.map(section=>{
  const roles=[...new Set([...section.roles,...section.practices.flatMap(practice=>Object.keys(practice.assignments))])];
  const rows=section.practices.map((practice,index)=>({id:`${themeOrder}-${section.key}-${index}`,practice:practice.practice,assignments:{...practice.assignments}}));
  const anomalies=rows.flatMap(row=>{const values=Object.values(row.assignments),a=values.filter(codes=>codes.includes('A')).length,r=values.filter(codes=>codes.includes('R')).length;return !a||a>1||!r?[{id:row.id,practice:row.practice,accountable:a,responsible:r}]:[];});
  return {...section,roles,rows,anomalies};
 });
}
