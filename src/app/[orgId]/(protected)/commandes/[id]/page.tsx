import {P6CommercialHistory} from '@/components/p6/P6CommercialHistory';

export default async function OrderHistory({params}:{params:Promise<{orgId:string;id:string}>}) {
 return <P6CommercialHistory {...await params} kind="order"/>;
}
