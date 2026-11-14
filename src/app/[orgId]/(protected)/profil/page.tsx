import { redirect } from "next/navigation";
import { profileAliasDestination } from "@/lib/profile/profileWorkspaceSection";

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 redirect(profileAliasDestination(await searchParams));
}
