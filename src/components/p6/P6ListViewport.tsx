"use client";
import {useEffect,useRef,type HTMLAttributes} from 'react';
/** Bound long informational lists without hiding items or altering analysis scopes/forms/tables. */
export function P6ListViewport({children,label,limit=5,...props}:HTMLAttributes<HTMLDivElement>&{label:string;limit?:number}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const container=root.current;if(!container)return;
  let frame=0;
  const managed=new Map<HTMLElement,{maxHeight:string;overflowY:string;scrollbarGutter:string;overscrollBehaviorY:string;tabindex:string|null;label:string|null}>();
  const restore=(list:HTMLElement)=>{const previous=managed.get(list);if(!previous)return;Object.assign(list.style,{maxHeight:previous.maxHeight,overflowY:previous.overflowY,scrollbarGutter:previous.scrollbarGutter,overscrollBehaviorY:previous.overscrollBehaviorY});for(const [key,value] of [['tabindex',previous.tabindex],['aria-label',previous.label]] as const){if(value===null)list.removeAttribute(key);else list.setAttribute(key,value);}delete list.dataset.p6BoundedList;delete list.dataset.p6ListCount;managed.delete(list);};
  const resize=new ResizeObserver(()=>schedule());
  const measure=()=>{
   frame=0;
   const lists=Array.from(container.querySelectorAll<HTMLElement>('ul,ol,[data-p6-scroll-list]')).filter(list=>list.closest('[data-p6-list-viewport]')===container&&!list.closest('form,fieldset,table,[role="grid"],[data-block-semantic="analysis-scope"],[data-block-semantic="chart"]')&&!list.parentElement?.closest('[data-p6-bounded-list]'));
   for(const list of managed.keys())if(!lists.includes(list)||!list.isConnected)restore(list);
   for(const list of lists){
    const rows=Array.from(list.children).filter((child):child is HTMLElement=>child instanceof HTMLElement&&!child.hidden&&getComputedStyle(child).display!=='none');
    if(rows.length<=limit){restore(list);continue;}
    const fifth=rows[limit-1],bounds=list.getBoundingClientRect(),bottom=fifth.getBoundingClientRect().bottom;
    if(!bounds.width||bottom<=bounds.top)continue;
    if(!managed.has(list)){managed.set(list,{maxHeight:list.style.maxHeight,overflowY:list.style.overflowY,scrollbarGutter:list.style.scrollbarGutter,overscrollBehaviorY:list.style.overscrollBehaviorY,tabindex:list.getAttribute('tabindex'),label:list.getAttribute('aria-label')});resize.observe(list);rows.slice(0,limit).forEach(row=>resize.observe(row));}
    const height=Math.ceil(bottom-bounds.top+list.scrollTop+Number.parseFloat(getComputedStyle(list).paddingBottom||'0'));
    list.style.maxHeight=`${height}px`;list.style.overflowY='auto';list.style.scrollbarGutter='stable';list.style.overscrollBehaviorY='contain';
    list.dataset.p6BoundedList=String(limit);list.dataset.p6ListCount=String(rows.length);if(!list.hasAttribute('tabindex'))list.tabIndex=0;if(!list.hasAttribute('aria-label'))list.setAttribute('aria-label',label);
   }
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
  const changes=new MutationObserver(schedule);changes.observe(container,{childList:true,subtree:true});resize.observe(container);schedule();
  return()=>{cancelAnimationFrame(frame);changes.disconnect();resize.disconnect();for(const list of managed.keys())restore(list);};
 },[children,label,limit]);
 return <div {...props} data-p6-list-viewport ref={root}>{children}</div>;
}
