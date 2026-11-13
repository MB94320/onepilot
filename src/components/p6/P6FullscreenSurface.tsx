"use client";
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode, type RefObject } from "react";
export function exitP6FullscreenSurface(target:HTMLElement|null){if(target?.classList.contains('project-visual-expanded'))document.dispatchEvent(new CustomEvent('p6:fullscreen-exit',{detail:target}));}

/** Shared viewport contract for adaptive charts/diagrams; includes real header, legend and padding. */
export function useP6SurfaceLayout(surfaceRef:RefObject<HTMLElement|null>,contentPadding=0){
 const [layout,setLayout]=useState({expanded:false,availableHeight:0,availableWidth:0});
 useEffect(()=>{
  const element=surfaceRef.current;if(!element)return;
  const measure=()=>{
   const expanded=element.classList.contains('project-visual-expanded');
   const style=getComputedStyle(element),padding=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom);
   const reserved=[...element.querySelectorAll('header,[data-p6-surface-legend]')].filter(node=>!node.parentElement?.closest('[data-p6-surface-legend]')).reduce((height,node)=>height+node.getBoundingClientRect().height,0);
   const availableHeight=expanded?Math.max(0,Math.floor(element.clientHeight-reserved-padding-contentPadding)):0;
   const availableWidth=expanded?Math.max(0,element.clientWidth-contentPadding):0;
   setLayout(previous=>previous.expanded===expanded&&previous.availableHeight===availableHeight&&previous.availableWidth===availableWidth?previous:{expanded,availableHeight,availableWidth});
  };
  const observer=new ResizeObserver(measure),classes=new MutationObserver(measure);
  observer.observe(element);element.querySelectorAll('header,[data-p6-surface-legend]').forEach(node=>observer.observe(node));
  classes.observe(element,{attributes:true,attributeFilter:['class']});measure();
  return()=>{observer.disconnect();classes.disconnect();};
 },[surfaceRef,contentPadding]);
 return layout;
}

/** Enlarge the existing DOM surface: no portal, dataset clone, request or remount. */
export function P6FullscreenSurface({ surfaceRef, children, className = "", ...props }: HTMLAttributes<HTMLElement> & { surfaceRef: RefObject<HTMLElement | null>; children: ReactNode }) {
  return <section {...props} ref={surfaceRef} data-p6-fullscreen-surface className={className}>{children}</section>;
}

/** APP_EXPANDED only: maximize inside browser content, never request native
 * browser/OS fullscreen. Historical function names remain for existing callers. */
export function useP6FullscreenSurface(targetRef: RefObject<HTMLElement | null>,onExpandedChange?:(expanded:boolean)=>void) {
  const [expanded, setExpanded] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const target = targetRef.current;
    const resize = () => requestAnimationFrame(() => { window.dispatchEvent(new Event("resize")); requestAnimationFrame(() => window.dispatchEvent(new Event("resize"))); });
    const restoreFocus = () => { if (returnFocus.current?.isConnected) returnFocus.current.focus(); returnFocus.current = null; };
    const update = () => { const active = Boolean(target?.classList.contains("project-visual-expanded")); setExpanded(active); onExpandedChange?.(active); if (!active) restoreFocus(); resize(); };
    const classes=new MutationObserver(update);
    if(target)classes.observe(target,{attributes:true,attributeFilter:['class']});
    const initialSync=requestAnimationFrame(update);
    const overflow = document.body.style.overflow;
    const role=target?.getAttribute('role'),modal=target?.getAttribute('aria-modal'),label=target?.getAttribute('aria-label');
    if (expanded && target) {
      document.body.style.overflow = "hidden";
      target.setAttribute('role','dialog');target.setAttribute('aria-modal','true');
      if(!label)target.setAttribute('aria-label',target.querySelector('h2,h3')?.textContent??'Vue agrandie');
      target.dataset.p6Expanded='app';
    }
    const close=()=>{target?.classList.remove('project-visual-expanded');setExpanded(false);onExpandedChange?.(false);restoreFocus();resize();};
    const escape = (event: KeyboardEvent) => {
      if (!target?.classList.contains('project-visual-expanded'))return;
      if(event.key==='Tab'){
        const controls=[...target.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter(node=>node.getClientRects().length>0);
        const first=controls[0],last=controls.at(-1);
        if(event.shiftKey&&(document.activeElement===first||!target.contains(document.activeElement))){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&(document.activeElement===last||!target.contains(document.activeElement))){event.preventDefault();first?.focus();}
      }
      if (event.key === "Escape") {
        const activeDialog=document.activeElement?.closest('[role="dialog"]');
        if(document.querySelector('[data-p6-discard-confirmation]')||activeDialog&&activeDialog!==target?.closest('[role="dialog"]'))return;
        event.preventDefault();
        close();
      }
    };
    const requestedExit=(event:Event)=>{
      if((event as CustomEvent).detail!==target)return;
      close();
    };
    document.addEventListener('p6:fullscreen-exit',requestedExit);
    document.addEventListener("keydown", escape);
    return () => {
      classes.disconnect();cancelAnimationFrame(initialSync);document.removeEventListener('p6:fullscreen-exit',requestedExit);document.removeEventListener('keydown',escape);
      if(expanded&&target){document.body.style.overflow=overflow;delete target.dataset.p6Expanded;for(const [name,value] of [['role',role],['aria-modal',modal],['aria-label',label]]){if(value==null)target.removeAttribute(name!);else target.setAttribute(name!,value);}}
    };
  }, [expanded, targetRef,onExpandedChange]);
  // A controlled surface owns its class in React. Strict Mode's effect replay
  // must not erase a restored expanded preference when a period query remounts.
  useEffect(() => { const target = targetRef.current; return () => {if(!onExpandedChange)target?.classList.remove("project-visual-expanded");}; }, [targetRef,onExpandedChange]);
  function toggleFullscreen() {
    const target = targetRef.current;
    if (!target) return;
    if (target.classList.contains('project-visual-expanded')) { target.classList.remove("project-visual-expanded");setExpanded(false);onExpandedChange?.(false);if(returnFocus.current?.isConnected)returnFocus.current.focus();returnFocus.current=null; }
    else {returnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;target.classList.add('project-visual-expanded');setExpanded(true);onExpandedChange?.(true);}
    window.dispatchEvent(new Event('resize'));
  }
  return { expanded, fallbackExpanded:expanded, toggleFullscreen };
}
