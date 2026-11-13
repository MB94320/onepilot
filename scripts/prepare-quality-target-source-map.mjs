/** Reads the existing extraction only. Never opens/executes a PowerPoint macro. */
import {readFileSync} from 'node:fs';
const source=JSON.parse(readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
const ranges=[[1,10],[11,20],[21,28],[29,39],[40,45],[46,55],[56,59],[60,63],[64,70],[71,78],[79,90],[91,102],[103,113],[114,124],[125,132],[133,139],[140,148],[149,152],[153,157],[158,166],[167,169],[170,175]];
const titles=['Gestion des Exigences','Risques et Opportunités','Planification','Gestion des KPI','Gestion des Réunions & Communication','Vérification et Validation','Capitalisation','Gestion de Configuration','Gestion Documentaire','Sécurité des Personnes','Sûreté et Sécurité des Données','Gestion des Ressources','Gestion de la Sous-Traitance','Process X-Shore','Process Transnat','Gestion des Non-Conformités','Gestion des Insatisfactions','Plan de Management Projet','Revue d’Opportunité','Pilotage de la Réponse','Revue de Contrat','Revue de Proposition'];
const changes={
 12:['Le registre canonique des risques reprend les risques et opportunités du dossier AVV.','DOP remplacé par le dossier AVV existant.'],
 19:['Les risques et leurs actions sont examinés dans les revues de pilotage internes du projet.','Comité historique remplacé par les revues canoniques du tenant.'],
 35:['Le tableau de bord est revu et analysé lors du pilotage interne du projet.','Comité historique remplacé par les revues internes existantes.'],
 59:['Les actions issues des retours d’expérience sont tracées dans le plan canonique et communiquées aux responsables Projet et Expertise concernés.','Responsabilités métier adaptées sans recopier les anciens rôles société.'],
 72:['Le plan de prévention applicable est validé par les responsables habilités ; la preuve de validation et la prise de connaissance par l’équipe sont conservées dans Documents.','Outil historique remplacé par la GED et les preuves canoniques ; aucune signature inventée.'],
 85:['Les données du projet sont conservées dans un espace sécurisé approuvé pour l’organisation auditée et le client concerné.','Ancienne marque remplacée par le tenant et son espace autorisé.'],
 101:['Les dossiers de compétences de l’équipe sont à jour dans le référentiel Ressources et Compétences autorisé.','Outil historique remplacé par le moteur canonique ; données non accessibles distinguées des évaluations absentes.'],
 115:['Les besoins de l’organisation sont formalisés, tracés dans le périmètre de travaux et transmis aux équipes de réalisation à distance concernées.','Ancienne organisation et outils documentaires remplacés par le périmètre canonique.'],
 126:['Un chef de projet coordonnant l’ensemble des livrables et un responsable commercial sont identifiés pour le projet transnational.','Rôles métier, sans anciennes appellations société ; assignation aux ressources autorisées.'],
 131:['Les accords de coopération entre les entités concernées sont disponibles, datés et approuvés par les personnes habilitées.','Ancienne organisation remplacée par les entités réellement concernées.'],
 140:['La satisfaction client est évaluée à la fréquence gouvernée du projet ; la baseline source est trimestrielle.','Fréquence source explicite, adaptable au contrat ; aucun score client déduit des acceptations.'],
 141:['Une NC canonique est ouverte après communication de l’insatisfaction client dans le délai gouverné ; la baseline source est de 3 jours.','Délai interne source explicite, pas présenté comme obligation ISO.'],
 142:['Les actions curatives sont mises en place et tracées dans le délai gouverné après l’insatisfaction ; la baseline source est de 5 jours.','Délai interne source explicite, réutilisation du plan Action canonique.'],
 148:['La NC issue d’une insatisfaction est clôturée par un validateur Qualité autorisé, après efficacité vérifiée et retour documenté à la satisfaction client.','Autorité APPROVE existante ; aucun nouveau rôle ou droit.'],
 153:['L’appel d’offres est analysé avant la qualification AO pour identifier exigences, attendus, positionnement de l’organisation et chances de gain.','Ancienne marque retirée ; rattachement au Gate 1 Qualification AO.'],
 155:['L’équipe de réponse et sa disponibilité sont identifiées lors de la qualification AO.','Correspond au Gate 1 ; aucune confusion avec le Gate 2 de construction de l’offre.'],
 156:['Le modèle de réalisation et le type d’engagement du projet cible sont définis et validés.','Classification historique ADM remplacée par les engagements du modèle P6ONE.'],
 157:['L’intérêt de l’opportunité est examiné lors de la qualification AO et la décision est conservée.','Rattachement au Gate 1 existant, pas nouveau Go/NoGo.'],
 162:['La complexité d’un projet de transformation est analysée et prise en compte dans son organisation et son niveau de pilotage, si applicable.','Ancienne classification interne retirée, contrôle métier conservé.'],
 164:['Le Gate 2 GO / NOGO de construction de l’offre intervient suffisamment avant son envoi pour permettre les corrections ou une révision du chiffrage.','Convergence avec le Gate 2 existant, NOGO interne vers Abandon.'],
 165:['Les revues d’engagement et arbitrages nécessaires sont planifiés selon les seuils financiers et risques gouvernés de l’organisation.','Instances et seuils internes historiques remplacés par la gouvernance explicite du tenant.'],
 168:['Les pénalités, garanties et responsabilités contractuelles de l’organisation sont identifiées et prises en compte dans les risques du projet cible.','Ancienne marque retirée ; même risque canonique AVV/Projet/Qualité.'],
};
const evalSlides=source.slides.filter(slide=>(slide.paragraphs??[]).some(text=>/^Maîtrise-t-on/.test(text)));
const questions=[];const themes=[];
for(const slide of evalSlides){
 const items=[];
 slide.paragraphs.forEach((text,index)=>{
  if(index===0&&text===String(slide.slide))return;
  if(!/^\d{1,3}$/.test(text))return;
  const order=Number(text),question=slide.paragraphs[index+1];
  if(order<1||order>175||!question||question.length<25||/^Maîtrise|Objectif|Retour|Commentaires/.test(question))return;
  items.push({order,question});
 });
 if(!items.length)throw Error(`No source questions on slide ${slide.slide}`);
 const themeIndex=ranges.findIndex(([start,end])=>items.every(item=>item.order>=start&&item.order<=end));
 if(themeIndex<0)throw Error(`Source range mismatch on slide ${slide.slide}`);
 const themeId=`QT-${String(themeIndex+1).padStart(2,'0')}`;
 const descriptionSlide=source.slides.find(item=>item.slide===slide.slide-2);
 const raciSlide=source.slides.find(item=>item.slide===slide.slide-1);
 themes.push({id:themeId,order:themeIndex+1,title:titles[themeIndex],scope:themeIndex>=18?'avv':'delivery',sourceSlide:slide.slide,descriptionSlide:descriptionSlide.slide,raciSlide:raciSlide.slide,sourceDescription:descriptionSlide.paragraphs.filter(text=>!/^\d+$/.test(text)),sourceRaci:raciSlide.paragraphs.filter(text=>!/^\d+$/.test(text))});
 for(const item of items){const adapted=changes[item.order];questions.push({id:`QT-Q${String(item.order).padStart(3,'0')}`,themeId,sourceQuestionId:`Q${String(item.order).padStart(3,'0')}`,sourceSlide:slide.slide,sourceOrder:item.order,sourceQuestion:item.question,question:adapted?.[0]??item.question,decision:adapted?'ADAPTEE':'REPRISE',justification:adapted?.[1]??'Pratique métier conservée ; objets P6ONE canoniques et applicabilité explicite.',enhancement2026:null,weight:1,mandatory:true});}
}
if(themes.length!==22||new Set(themes.map(theme=>theme.id)).size!==22||questions.length!==175||new Set(questions.map(question=>question.sourceOrder)).size!==175||questions.some((question,index)=>question.sourceOrder!==index+1))throw Error('Source count/order differs from expected; do not fill missing questions');
const sourceMap={source:{reference:'ADM234_SU_35_10',sha256:source.sha256,slideCount:source.slideCount,themeCount:themes.length,questionCount:questions.length,macroExecuted:false},themes,questions};
console.log(JSON.stringify(sourceMap,null,2));
