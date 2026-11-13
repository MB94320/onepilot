'use client';
import {createContext,useContext,type ReactNode} from 'react';
import type {P6ExportPolicy} from '@/lib/p6-ui/exportAuthorization';
const Context=createContext<P6ExportPolicy|null>(null);
export function P6ExportPolicyProvider({value,children}:{value:P6ExportPolicy;children:ReactNode}){return <Context.Provider value={value}>{children}</Context.Provider>;}
export const useP6ExportPolicy=()=>useContext(Context);
