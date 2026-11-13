import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireAdminSection, type AdminContext, type AdminSection } from "@/lib/admin/adminContext";
import { readAdminModel } from "./readModelCore";
export type { AdminRow } from "./readModelCore";

/** Only a resolved, verified server context selects the read scope. */
export async function readAdminSection(context: AdminContext, section: AdminSection, page = 0) {
  requireAdminSection(context, section);
  const db = await createClient();
  return readAdminModel(db, context, section, page);
}
