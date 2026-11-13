"use client";
import {useMemo} from 'react';
import {p6CurrencyOptions} from '@/lib/p6-ui/currencyOptions';
import {P6SearchableSelect} from './P6SearchableSelect';

export function P6CurrencySelect({value,onChange,disabled=false}:{value:string;onChange:(value:string)=>void;disabled?:boolean}) {
  const options=useMemo(()=>p6CurrencyOptions(value),[value]);
  return <P6SearchableSelect label="Devise *" value={value} options={options} onChange={onChange} disabled={disabled}/>;
}
