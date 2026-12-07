import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import Dashboard from "../../components/admin/Dashboard";
export const dynamic = "force-dynamic";
export default async function Page() {
  const db = await createClient("readonly");
  const { data, error } = await db.rpc("is_catalog_admin");
  if (error || !data) redirect("/login");
  return <Dashboard />;
}
