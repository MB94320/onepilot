import { BadgeCheck,CalendarDays,ChartNoAxesCombined,CircleDollarSign,ClipboardCheck,Files,HandCoins,ListChecks,PackageCheck,ReceiptText,ShieldAlert,Sparkles,Timer,Users } from 'lucide-react';
import { IconRegistry,type BusinessIconKey } from '@/lib/business/semantics';
const icons={BadgeCheck,CalendarDays,ChartNoAxesCombined,CircleDollarSign,ClipboardCheck,Files,HandCoins,ListChecks,PackageCheck,ReceiptText,ShieldAlert,Sparkles,Timer,Users};
export function P6BusinessIcon({concept}:{concept:BusinessIconKey}){const Icon=icons[IconRegistry[concept]];return <Icon aria-hidden size={18}/>;}
