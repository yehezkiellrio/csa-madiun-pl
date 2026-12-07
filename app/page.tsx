import { products } from "../lib/catalog";
import Catalog from "../components/Catalog";
export const dynamic = "force-dynamic";
export default async function Page() {
  return <Catalog rows={await products()} initial={Date.now()} />;
}
