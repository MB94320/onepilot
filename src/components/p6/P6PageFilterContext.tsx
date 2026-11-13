"use client";
import {createContext,useCallback,useContext,useMemo,useState,type ReactNode} from 'react';
/** Presentation coordination only; each page still owns its authorized dataset and filters. */
const PageFilterContext=createContext<{active:boolean;register:(id:string)=>()=>void}|null>(null);
export function P6PageFilterProvider({children}:{children:ReactNode}){
 const [scopes,setScopes]=useState<Set<string>>(()=>new Set());
 const register=useCallback((id:string)=>{setScopes(current=>new Set(current).add(id));return()=>setScopes(current=>{const next=new Set(current);next.delete(id);return next;});},[]);
 const value=useMemo(()=>({active:scopes.size>0,register}),[scopes,register]);
 return <PageFilterContext.Provider value={value}>{children}</PageFilterContext.Provider>;
}
export function useP6PageFilterContext(){return useContext(PageFilterContext);}
