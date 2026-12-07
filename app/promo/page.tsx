import { summaries } from "../../lib/catalog";
import Promo from "../../components/Promo";
export const dynamic = "force-dynamic";
export default async function Page() {
  return <Promo rows={await summaries()} initial={Date.now()} />;
}
