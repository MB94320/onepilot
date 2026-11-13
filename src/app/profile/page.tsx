import { redirect } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { readSelfProfile } from "@/lib/server/profile/readProfile";
import { ProfileWorkspace } from "@/components/profile/ProfileWorkspace";
export default async function Page(){
 const model=await readSelfProfile();
 if(!model)redirect("/login");
 return <AppShell title="Profil"><ProfileWorkspace model={model}/></AppShell>;
}
