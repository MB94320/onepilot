'use client';
import {createContext,useContext,type ReactNode} from 'react';
import {P6RowActionMenuProvider} from '@/components/p6/P6Primitives';
export type ResourceCapabilities={canRead:boolean;canWrite:boolean;canExport:boolean;canValidate?:boolean;canApprove?:boolean};
const Context=createContext<ResourceCapabilities>({canRead:false,canWrite:false,canExport:false});
export function ResourceCapabilitiesProvider({value,children}:{value:ResourceCapabilities;children:ReactNode}){return <Context.Provider value={value}><P6RowActionMenuProvider menuOnly>{children}</P6RowActionMenuProvider></Context.Provider>;}
export function useResourceCapabilities(){return useContext(Context);}
