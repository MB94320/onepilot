import {formatP6Date,formatP6DateTime} from '../../lib/p6-ui/formatters.ts';
import {resourceSkillLevel,resourceSkillValidation} from '../../lib/hr/resourceSkills.ts';
import type {ResourceSkillObservation} from '../../lib/hr/resourceSkillWorkspace.ts';

const fr={
 title:'Historique de l’évaluation',source:'Compétence canonique',pending:'Vérification de l’évaluation sélectionnée…',
 unavailable:'Évaluation indisponible',detail:'L’évaluation n’est pas disponible pour cette ressource.',back:'Revenir aux évaluations',
 unknown:'Non renseigné',declared:'Niveau déclaré',declaredAt:'Déclaration (UTC)',validated:'Niveau validé',validatedAt:'Trace de validation (UTC)',
 validUntil:'Fin de validité',validation:'État de validation',verified:'Validée avec preuve',expired:'Expirée',rejected:'Refusée',unproven:'Validation non prouvée',
};
const en:typeof fr={
 title:'Assessment history',source:'Canonical skill',pending:'Checking the selected assessment…',
 unavailable:'Assessment unavailable',detail:'The assessment is unavailable for this resource.',back:'Back to assessments',
 unknown:'Not provided',declared:'Declared level',declaredAt:'Declaration (UTC)',validated:'Validated level',validatedAt:'Validation record (UTC)',
 validUntil:'Valid until',validation:'Validation status',verified:'Validated with evidence',expired:'Expired',rejected:'Rejected',unproven:'Validation unproven',
};
export const resourceSkillAssessmentHistoryCopy=(locale:'fr'|'en')=>locale==='en'?en:fr;

export function resourceSkillAssessmentHistoryItems(row:ResourceSkillObservation,locale:'fr'|'en',asOf?:string) {
 const copy=resourceSkillAssessmentHistoryCopy(locale);
 const options={locale,timeZone:'UTC',fallback:copy.unknown};
 const validation=resourceSkillValidation(row,asOf);
 const state=validation.validated?copy.verified:validation.label.startsWith('Expirée')?copy.expired:row.validation_status==='rejected'?copy.rejected:copy.unproven;
 const level=(value:unknown)=>{
  const number=resourceSkillLevel(value);
  return number===null?copy.unknown:`N${number}`;
 };
 return [
  {label:copy.declared,value:level(row.self_assessed_level)},
  {label:copy.declaredAt,value:formatP6DateTime(row.self_assessed_at,options)},
  {label:copy.validated,value:validation.validated?level(row.current_level):copy.unknown},
  {label:copy.validatedAt,value:formatP6DateTime(row.validated_at,options)},
  {label:copy.validUntil,value:formatP6Date(row.valid_until,options)},
  {label:copy.validation,value:state},
 ];
}
