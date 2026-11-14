import type {WhyTree} from '@/lib/business/qualityRecords';
/** Read-only rendering of the canonical cause tree; validation and editing stay in the canonical form. */
export function QualityCauseTree({tree,parentId=null,depth=0,english=false}:{tree:WhyTree;parentId?:string|null;depth?:number;english?:boolean}){
 const nodes=tree.nodes.filter(node=>node.parentId===parentId);
 return <ol className={depth>0&&depth<5?'ml-3 space-y-2 border-l border-slate-200 pl-3 dark:border-slate-700':'space-y-2'}>{nodes.map(node=><li key={node.id} className="min-w-0 break-words py-2 text-sm"><p className="text-xs text-slate-500 dark:text-slate-400">{english?'Level':'Niveau'} {depth+1} · {node.nature==='escape'?(english?'Escape':'Non-détection'):'Occurrence'}</p><p className="whitespace-pre-wrap">{node.cause}</p><p className="text-xs">{node.validated?(english?'Validated cause':'Cause validée'):(english?'Hypothesis to validate':'Hypothèse à valider')} · {english?'Evidence':'Preuve'} · {node.evidence||(english?'Not provided':'Non renseignée')}</p><QualityCauseTree tree={tree} parentId={node.id} depth={depth+1} english={english}/></li>)}</ol>;
}
