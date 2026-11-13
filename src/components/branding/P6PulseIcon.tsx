import {createLucideIcon} from 'lucide-react';

/** P6ONE Pulse mark: six connected business domains around a central
 * intelligence pulse. This is an assistant pictogram, not a P6ONE master logo. */
export const P6PulseIcon=createLucideIcon('P6Pulse',[
 ['path',{d:'M12 5.2 17.9 8.6v6.8L12 18.8l-5.9-3.4V8.6L12 5.2Z',key:'core'}],
 ['path',{d:'m8.8 12 1.8-1.8 2.1 3.6 2.5-2.5',key:'pulse'}],
 ['path',{d:'M12 5.2V3.4M17.9 8.6l1.6-.9M17.9 15.4l1.6.9M12 18.8v1.8M6.1 15.4l-1.6.9M6.1 8.6l-1.6-.9',key:'links'}],
 ['circle',{cx:'12',cy:'2.4',r:'1',key:'domain-1'}],
 ['circle',{cx:'20.4',cy:'7.2',r:'1',key:'domain-2'}],
 ['circle',{cx:'20.4',cy:'16.8',r:'1',key:'domain-3'}],
 ['circle',{cx:'12',cy:'21.6',r:'1',key:'domain-4'}],
 ['circle',{cx:'3.6',cy:'16.8',r:'1',key:'domain-5'}],
 ['circle',{cx:'3.6',cy:'7.2',r:'1',key:'domain-6'}],
]);
