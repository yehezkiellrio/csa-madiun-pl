import { products, stockSnapshot, summaries } from "../../../lib/catalog";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const updatedAt = new Date().toISOString();
  try {
    const [items, programs, stock] = await Promise.all([
      products(),
      summaries(),
      stockSnapshot(),
    ]);
    return Response.json(
      { products: items, summaries: programs, ...stock, updatedAt },
      { headers },
    );
  } catch {
    return Response.json(
      { error: "Katalog belum dapat disinkronkan." },
      { status: 503, headers },
    );
  }
}
