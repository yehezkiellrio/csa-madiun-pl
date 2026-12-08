import { products, summaries } from "../../../lib/catalog";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const updatedAt = new Date().toISOString();
  try {
    const [items, programs] = await Promise.all([products(), summaries()]);
    return Response.json(
      { products: items, summaries: programs, updatedAt },
      { headers },
    );
  } catch {
    return Response.json(
      { error: "Katalog belum dapat disinkronkan." },
      { status: 503, headers },
    );
  }
}
