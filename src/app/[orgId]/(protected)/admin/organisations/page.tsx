import { AdminRoute } from "@/components/admin/AdminRoute";
// Global organization directory is denied even to Founder while scope=tenant.
export default async function Page({params}:{params:Promise<{orgId:string}>}){const {orgId}=await params;return <AdminRoute scope="tenant" reference={orgId} section="organizations"/>;}
