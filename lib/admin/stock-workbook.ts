import Decimal from "decimal.js";
import { read, utils, type CellObject } from "xlsx";
import { stockNameOrder, type StockInput } from "../stock";

const fields = [
  "fc_stockcode",
  "fv_stockname",
  "fv_brandname",
  "fv_packname",
  "fn_onhand",
] as const;
const maxOnhand = 999999999999.99;

function text(cell: CellObject | undefined) {
  if (cell?.t === "e") return "";
  if (typeof cell?.v === "string") return cell.v.trim();
  return cell?.t === "n" &&
    typeof cell.v === "number" &&
    Number.isFinite(cell.v)
    ? String(cell.v)
    : "";
}

function code(cell: CellObject | undefined) {
  if (cell?.t !== "n" || typeof cell.v !== "number") return text(cell);
  if (!Number.isSafeInteger(cell.v)) return "";
  // Preserve padded numeric codes such as 00123 as well as text codes.
  const displayed = cell.w?.trim() ?? "";
  return /^0\d+$/.test(displayed) ? displayed : String(cell.v);
}

function quantity(cell: CellObject | undefined): number | null {
  const value = cell?.v;
  let amount;
  if (cell?.t === "n" && typeof value === "number" && Number.isFinite(value)) {
    amount = new Decimal(value);
  } else if (cell?.t !== "e" && typeof value === "string") {
    const s = value.trim();
    // Text exports may include Indonesian or English grouping. The database
    // stores at most two decimals, so a single 3-digit group denotes thousands.
    const canonical = /^\d+(?:[.,]\d{1,2})?$/.test(s)
      ? s.replace(",", ".")
      : /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s)
        ? s.replaceAll(".", "").replace(",", ".")
        : /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(s)
          ? s.replaceAll(",", "")
          : null;
    if (canonical === null) return null;
    amount = new Decimal(canonical);
  } else return null;
  return amount.lt(0) || amount.gt(maxOnhand) || amount.decimalPlaces() > 2
    ? null
    : amount.toNumber();
}

export function inspectStock(buffer: ArrayBuffer) {
  const book = read(buffer, { type: "array" });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) throw new Error("Workbook tidak memiliki sheet.");
  const cellsByRow = new Map<number, Map<number, CellObject>>();
  // Iterate populated cells only, retaining the original Excel row numbers.
  for (const [address, cell] of Object.entries(sheet)) {
    if (
      address.startsWith("!") ||
      (cell.t === "z" && !cell.f) ||
      (typeof cell.v === "string" && !cell.v.trim() && !cell.f)
    )
      continue;
    const { r, c } = utils.decode_cell(address);
    let row = cellsByRow.get(r);
    if (!row) cellsByRow.set(r, (row = new Map()));
    row.set(c, cell);
  }
  const sorted = [...cellsByRow].sort(([a], [b]) => a - b);
  const header = sorted.findIndex(([, row]) => {
    const names = new Set(
      [...row.values()].map((cell) => text(cell).toLowerCase()),
    );
    return fields.every((field) => names.has(field));
  });
  if (header < 0) {
    throw new Error(
      "Header sheet pertama harus memuat " + fields.join(", ") + ".",
    );
  }
  const [headerRow, headerCells] = sorted[header];
  const columns = fields.map((field) => {
    const matches = [...headerCells].filter(
      ([, cell]) => text(cell).toLowerCase() === field,
    );
    if (matches.length !== 1)
      throw new Error(`Baris ${headerRow + 1} · Header ${field} duplikat.`);
    return matches[0][0];
  });

  const rows: StockInput[] = [];
  const errors: { row: number; message: string }[] = [];
  const seen = new Map<string, number>();
  const counts = new Map<string, number>();
  let total = new Decimal(0);
  for (const [r, cells] of sorted.slice(header + 1)) {
    const [codeCell, nameCell, brandCell, packCell, onhandCell] = columns.map(
      (c) => cells.get(c),
    );
    const stock_code = code(codeCell);
    const stock_name = text(nameCell);
    const brand_name = text(brandCell);
    const pack_name = text(packCell);
    const onhand = quantity(onhandCell);
    const problems = [];
    if (!stock_code) problems.push("fc_stockcode wajib berisi kode yang valid");
    else {
      const first = seen.get(stock_code);
      if (first) problems.push(`kode ${stock_code} duplikat (baris ${first})`);
      else seen.set(stock_code, r + 1);
    }
    if (!stock_name) problems.push("fv_stockname wajib diisi");
    if (!brand_name) problems.push("fv_brandname wajib diisi");
    if (!pack_name) problems.push("fv_packname wajib diisi");
    if (onhand === null)
      problems.push(
        "fn_onhand harus berupa angka 0–999.999.999.999,99, maksimal dua desimal",
      );
    if (problems.length || onhand === null) {
      errors.push({ row: r + 1, message: problems.join(" · ") });
      continue;
    }
    rows.push({ stock_code, stock_name, brand_name, pack_name, onhand });
    counts.set(brand_name, (counts.get(brand_name) ?? 0) + 1);
    total = total.plus(onhand);
  }
  if (!rows.length && !errors.length) {
    errors.push({
      row: headerRow + 1,
      message: "Belum ada baris stok di bawah header.",
    });
  }
  const brands = [...counts].sort(
    ([a, countA], [b, countB]) =>
      countB - countA || stockNameOrder.compare(a, b),
  );
  return { rows, errors, brands, total: total.toFixed(2) };
}

export type StockPreview = ReturnType<typeof inspectStock>;
