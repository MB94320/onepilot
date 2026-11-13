import {progressPresentation} from '@/lib/projects/progressPresentation';
/** One compact progress display for registries, cards and property lists. Unknown is never zero. */
export function P6Progress({value,label='Avancement'}:{value:number|null|undefined;label?:string}){
 const progress=progressPresentation(value);
 if(!progress)return <span className="text-xs text-slate-500 dark:text-slate-400">Non renseigné</span>;
 return <div data-p6-progress className="min-w-24 max-w-48"><span className="block text-xs tabular-nums">{progress.label}</span><div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.value} aria-valuetext={progress.label} className="mt-1 h-1.5 overflow-hidden rounded-full bg-indigo-100 dark:bg-indigo-950"><span className="block h-full rounded-full bg-indigo-500 dark:bg-indigo-400" style={{width:progress.value+'%'}}/></div></div>;
}
