'use client';
import {createContext} from 'react';
/** Each nested drawer owns its action outlet; moving the footer never remounts fields. */
export const P6DrawerFooterContext=createContext<HTMLElement|null>(null);
