import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import Login from "../../components/admin/Login";
export const dynamic = "force-dynamic";
export default async function Page() {
  const db = await createClient("readonly");
  const {
    data: { user },
  } = await db.auth.getUser();
  if (user && (await db.rpc("is_catalog_admin")).data) redirect("/admin");
  return <Login />;
}
