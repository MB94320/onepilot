/** Canonical Qualité view catalogue. Analytical registers are distinct from
 * charts; business/query keys and every existing destination are preserved. */
export type QualityWorkflowKey='summary'|'requirements'|'pilotage'|'analyses'|'matrix'|'actions'|'charts'|'alerts';
export function qualityWorkflowViews(mode:string):{key:QualityWorkflowKey;label:string}[]{return [
 {key:'summary',label:'Synthèse'},...(mode==='quality'?[{key:'requirements' as const,label:'Exigences'}]:[]),
 {key:'pilotage',label:'Registre'},{key:'analyses',label:'Analyse par projet'},
 ...(mode==='risks'?[{key:'matrix' as const,label:'Matrice 4×4'}]:[]),
 ...(['quality','risks','nonconformities'].includes(mode)?[{key:'actions' as const,label:'Actions liées'}]:[]),
 {key:'charts',label:'Graphiques'},{key:'alerts',label:'Alertes'},
];}
