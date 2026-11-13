import {P6CommercialHistory} from '@/components/p6/P6CommercialHistory';

export default async function OfferHistory({params}:{params:Promise<{orgId:string;id:string}>}) {
 return <P6CommercialHistory {...await params} kind="quote"/>;
}
