const subscriptionIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Link to one contract only after the caller has confirmed both current
 * tenant reads and Admin access. The Admin register resolves the ID again
 * against its own authorized rows. */
export function accountSubscriptionAdminHref(organizationRoute:unknown,subscriptionId:unknown,allowed:boolean){
 const organization=typeof organizationRoute==='string'?organizationRoute.trim():'';
 const id=typeof subscriptionId==='string'&&subscriptionIdPattern.test(subscriptionId)?subscriptionId.toLowerCase():null;
 if(!allowed||!organization||!id)return null;
 return `/${encodeURIComponent(organization)}/admin/abonnements?${new URLSearchParams({admin_subscription:id})}`;
}
