import {Children,Fragment,cloneElement,createElement,isValidElement,type ReactNode} from 'react';
type FilterNodeProps={children?:ReactNode;className?:string;'aria-label'?:string;title?:string};
/** Keep caller-controlled fields intact while giving flattened fragment children
 * keys scoped by their original parent. Nested grids keep their own layout. */
export function namedGoldenFilters(children:ReactNode,parentKey='filters'):ReactNode[]{
 return Children.toArray(children).flatMap<ReactNode>((child,index)=>{
  if(!isValidElement<FilterNodeProps>(child))return [child];
  const key=parentKey+'/'+String(child.key??index);
  if(child.type===Fragment)return namedGoldenFilters(child.props.children,key);
  if(['select','input','textarea'].includes(String(child.type))){
   const label=child.props['aria-label']??child.props.title??'Filtre';
   return [createElement('label',{key,className:'block min-w-0 text-xs font-medium text-slate-700 dark:text-slate-200'},createElement('span',{className:'mb-1 block'},label),child)];
  }
  if(child.type==='div'&&/\bgrid\b/.test(child.props.className??''))return [cloneElement(child,{key,className:(child.props.className??'')+' col-span-full',children:namedGoldenFilters(child.props.children,key)})];
  return [cloneElement(child,{key})];
 });
}
