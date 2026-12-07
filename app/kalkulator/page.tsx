import { products } from "../../lib/catalog";
import Calculator from "../../components/Calculator";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ sku?: string }>;
}) {
  const { sku } = await searchParams;
  const p =
    typeof sku === "string" && sku ? (await products(sku))[0] : undefined;
  return (
    <Calculator
      key={p?.sku_code || "manual"}
      p={p}
      missing={!!sku && !p}
      initial={Date.now()}
    />
  );
}
