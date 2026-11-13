import { AdminRoute } from "@/components/admin/AdminRoute";
export default async function Page({params}:{params:Promise<{orgId:string}>}){const {orgId}=await params;return <AdminRoute scope="tenant" reference={orgId} section="subscriptions"/>;}
