import AppShell from "@/components/layout/AppShell";
import { getAdminContext } from "@/lib/server/admin/context";
import { AdminDenied } from "@/lib/admin/adminContext";
import { redirect } from "next/navigation";
export default async function PlatformAdminLayout({children}:{children:React.ReactNode}) {
 try{await getAdminContext("platform");}catch(error){if(error instanceof AdminDenied)redirect(error.status === 401 ? "/login" : "/access-denied?code=ROLE_DENIED");throw error;}
 return <AppShell title="Administration plateforme">{children}</AppShell>;
}
