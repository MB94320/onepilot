import type { BusinessFormula } from '@/lib/business/formula';
export function P6Formula({formula,label}:{formula:BusinessFormula;label?:string}) {
 return <span role="math" aria-label={`${label ? label+' = ' : ''}${formula.numerator ? formula.numerator+' divisé par '+formula.denominator : formula.expression}${formula.multiplier?' fois '+formula.multiplier:''}`} title={formula.explanation} className="inline-flex flex-wrap items-center gap-2 text-xs leading-5">
 {label && <strong>{label} =</strong>}{formula.numerator ? <span className="inline-flex max-w-full flex-col text-center"><span className="border-b border-current px-2 pb-1">{formula.numerator}</span><span className="px-2 pt-1">{formula.denominator}</span></span> : <span>{formula.expression}</span>}{formula.multiplier && <span>× {formula.multiplier}</span>}{formula.unit && <span className="text-slate-500 dark:text-slate-400">({formula.unit})</span>}<span className="sr-only">{formula.explanation}</span></span>;
}
