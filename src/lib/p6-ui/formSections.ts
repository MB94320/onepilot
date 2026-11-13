const sections=[
 ['identity','Identification'],['qualification','Statut et qualification'],['responsibility','Responsabilités'],['planning','Planning et charge'],['evaluation','Évaluation et traitement'],['acceptance','Contrôles et acceptation'],['links','Liens et dépendances'],['business','Données métier'],['evidence','Preuves et commentaires'],
] as const;
function sectionFor(key:string){
 if(['code','name','title','description','resource_name','question_code'].includes(key))return 'identity';
 if(/^(owner|assignee|manager|responsible|approver|contributor)/.test(key))return 'responsibility';
 if(/^(source|origin)|_id$/.test(key))return 'links';
 if(/^(proof|evidence)|comment|justification/.test(key))return 'evidence';
 if(/^(quality_status|acceptance|accepted|actual_delivery|rejection)/.test(key))return 'acceptance';
 if(/status|category|priority|severity|_type$|^level$/.test(key))return 'qualification';
 if(/probability|impact|strategy|mitigation|contingency|trigger|effectiveness|root_cause|expected_result|actual_result/.test(key))return 'evaluation';
 if(/_date$|_at$|_hours$|allocation|progress_percent|hourly_cost/.test(key))return 'planning';
 return 'business';
}
/** Every declared field appears exactly once. This groups presentation, never changes permissions or values. */
export function groupBusinessFormFields<T extends {key:string}>(fields:readonly T[]){
 return sections.map(([key,title])=>({key,title,fields:fields.filter(field=>sectionFor(field.key)===key)})).filter(section=>section.fields.length>0);
}
