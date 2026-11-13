'use client';
import {Children,isValidElement,type ComponentProps} from 'react';
import {Legend,RadarChart} from 'recharts';
/** The shared card owns the bottom legend/readout; never reserve a side column. */
export function P6RadarChart({children,...props}:ComponentProps<typeof RadarChart>){
 return <RadarChart cx="50%" cy="50%" outerRadius="80%" {...props}>{Children.toArray(children).filter(child=>!isValidElement(child)||child.type!==Legend)}</RadarChart>;
}
