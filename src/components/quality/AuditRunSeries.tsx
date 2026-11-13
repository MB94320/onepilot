'use client';
import {P6Accordion,P6Button,P6PropertyGrid,P6SectionCard} from '@/components/p6/P6Primitives';
import {formatP6Percent} from '@/lib/p6-ui/formatters';

type Series={id:string;name:string;answered:number;total:number;score:number|null;state:string};

/** Navigation only: a completed series or click never validates an assessment. */
export function AuditRunSeries({themes,activeThemeId,questionPosition,questionTotal,answered,total,onSelect}:{themes:readonly Series[];activeThemeId:string;questionPosition:number|null;questionTotal:number;answered:number;total:number;onSelect:(themeId:string)=>void}){
 return <P6SectionCard title="Audit complet · parcours guidé" description="Traitez les questions dans l’ordre, puis consultez le bilan de chaque série avant de passer à la suivante. Les réponses et validations restent explicites.">
  <P6PropertyGrid items={[{label:'Série en cours',value:`${themes.findIndex(theme=>theme.id===activeThemeId)+1}/${themes.length}`},{label:'Position dans le référentiel',value:questionPosition==null?'Non disponible':`Question ${questionPosition}/${questionTotal}`},{label:'Évaluations renseignées',value:`${answered}/${total}`}]}/>
  <P6Accordion title={`Séries du parcours · ${themes.length} thèmes`}>
   <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">Ouvrir une série permet de reprendre ses questions, sans compléter ou valider les autres séries.</p>
   <nav aria-label="Séries de l’audit complet" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
    {themes.map((theme,index)=><P6Button key={theme.id} aria-current={theme.id===activeThemeId?'step':undefined} onClick={()=>onSelect(theme.id)} className="h-auto min-h-16 justify-start text-left"><span className="block min-w-0 whitespace-normal"><span className="block">{index+1}. {theme.name}</span><span className="block text-xs font-normal">{theme.answered}/{theme.total} traitées · {theme.score==null?theme.state:formatP6Percent(theme.score,{precision:2})}</span></span></P6Button>)}
   </nav>
  </P6Accordion>
 </P6SectionCard>;
}
