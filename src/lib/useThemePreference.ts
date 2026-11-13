"use client";
import { useCallback, useEffect, useSyncExternalStore } from "react";
function subscribe(callback:()=>void) {
 const observer=new MutationObserver(callback);observer.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
 window.addEventListener("p6-theme-preference",callback);window.addEventListener("storage",callback);
 return ()=>{observer.disconnect();window.removeEventListener("p6-theme-preference",callback);window.removeEventListener("storage",callback);};
}
function storedTheme(){try{return localStorage.getItem("onepilot.theme") ?? "system";}catch{return "system";}}
export function useThemePreference() {
 const theme=useSyncExternalStore(subscribe,()=>document.documentElement.classList.contains("dark")?"dark":"light",()=>"light");
 const mode=useSyncExternalStore(subscribe,storedTheme,()=>"system");
 const setTheme=useCallback((next:string)=>{
  if(!["light","dark","system"].includes(next))return;
  document.documentElement.classList.toggle("dark",next==="dark"||(next==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches));
  try{localStorage.setItem("onepilot.theme",next);}catch{/* Usable without local storage. */}
  window.dispatchEvent(new Event("p6-theme-preference"));
 },[]);
 useEffect(()=>{
  const media=window.matchMedia("(prefers-color-scheme: dark)");
  const apply=()=>{const saved=storedTheme();document.documentElement.classList.toggle("dark",saved==="dark"||(saved==="system"&&media.matches));};
  apply();media.addEventListener("change",apply);window.addEventListener("storage",apply);
  return ()=>{media.removeEventListener("change",apply);window.removeEventListener("storage",apply);};
 },[]);
 return [theme,setTheme,mode] as const;
}
