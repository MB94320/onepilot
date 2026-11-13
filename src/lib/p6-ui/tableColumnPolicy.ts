/** Presentation metadata only: no column or data is removed from the export. */
export function withEssentialColumns<T extends {label:string;secondary?:boolean}>(columns:T[],essentialLabels:readonly string[]):(T&{secondary?:boolean})[]{
 const essential=new Set(essentialLabels);
 if(!columns.some(column=>essential.has(column.label)))return columns;
 return columns.map(column=>({...column,secondary:!essential.has(column.label)}));
}
export const projectEssentialColumns:Record<string,readonly string[]>={
 portfolio:['N° projet','Désignation du projet','Client','Chef de projet','Priorité','Date de fin','Avancement physique','Statut','Budget commandé','Marge prévisionnelle'],
 actions:['N° action','Intitulé','N° projet','Origine','Responsable','Priorité','Fin prévisionnelle','Avancement','Statut','Efficacité'],
};
