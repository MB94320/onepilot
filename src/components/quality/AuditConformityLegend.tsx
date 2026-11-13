import {P6SemanticBadge} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
export function AuditConformityLegend(){
 const english=useP6SelectorLanguage()==='EN';
 return <div aria-label={english?'Compliance legend':'Légende conformité'} className="flex flex-wrap gap-2">
  <P6SemanticBadge tone="success" label={english?'Compliant ≥ 80%':'Conforme ≥ 80 %'}/>
  <P6SemanticBadge tone="warning" label={english?'Partially compliant ≥ 65% and < 80%':'Partiellement conforme ≥ 65 et < 80 %'}/>
  <P6SemanticBadge tone="danger" label={english?'Non-compliant < 65%':'Non conforme < 65 %'}/>
  <P6SemanticBadge tone="neutral" label={english?'N/A · excluded from calculation':'NA · exclu du calcul'}/>
  <P6SemanticBadge tone="neutral" label={english?'Not assessed / incomplete':'Non évalué / incomplet'}/>
 </div>;
}
