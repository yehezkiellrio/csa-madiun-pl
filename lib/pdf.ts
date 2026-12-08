import type { jsPDF } from "jspdf";
import { cleanPackaging, customerName, customerText } from "./customer-text";
import {
  quoteCount,
  quoteMoney,
  tierPrices,
  type PricedQuoteLine,
  type SalesProfile,
} from "./quote";
import type { getEffectiveProductPricing } from "./pricing";
import type { ProductWithTiers } from "./types";

export type CatalogPdfItem = {
  p: ProductWithTiers;
  q: ReturnType<typeof getEffectiveProductPricing>;
};
export type CatalogLayout = "photos" | "table";

type Picture = { jpeg: string; width: number; height: number };
export async function loadImageAsJpeg(
  url: string,
  maxDim: number,
): Promise<Picture | null> {
  if (!url) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  let objectUrl: string | undefined;
  try {
    const response = await fetch(url, {
      mode: "cors",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) return null;
    objectUrl = URL.createObjectURL(await response.blob());
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const scale = Math.min(
      1,
      maxDim / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const painter = canvas.getContext("2d");
    if (!painter) return null;
    painter.fillStyle = "#ffffff";
    painter.fillRect(0, 0, canvas.width, canvas.height);
    painter.drawImage(image, 0, 0, canvas.width, canvas.height);
    return {
      jpeg: canvas.toDataURL("image/jpeg", 0.82),
      width: canvas.width,
      height: canvas.height,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

const blue = "#0067ce";
const dark = "#182638";
const muted = "#526276";
const rule = "#dbe4ed";
const margin = 14;
const right = 196;
const inner = right - margin;
const bodyEnd = 273;
const printedDay = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function font(doc: jsPDF, size: number, bold = false, color = dark) {
  doc.setFont("helvetica", bold ? "bold" : "normal");
  doc.setFontSize(size);
  doc.setTextColor(color);
}

function pdfText(text: string) {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\u202f|\xa0/g, " ");
}
function wrap(doc: jsPDF, text: string, width: number): string[] {
  return doc.splitTextToSize(pdfText(text), width);
}
function shorten(doc: jsPDF, lines: string[], limit: number, width: number) {
  if (lines.length <= limit) return lines;
  const visible = lines.slice(0, limit);
  let last = visible[limit - 1];
  while (last && doc.getTextWidth(last + "...") > width)
    last = last.slice(0, -1);
  visible[limit - 1] = last.trimEnd() + "...";
  return visible;
}

function picture(
  doc: jsPDF,
  image: Picture | null,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  if (!image) return false;
  try {
    const scale = Math.min(width / image.width, height / image.height);
    const w = scale * image.width,
      h = scale * image.height;
    doc.addImage(
      image.jpeg,
      "JPEG",
      x + (width - w) / 2,
      y + (height - h) / 2,
      w,
      h,
    );
    return true;
  } catch {
    return false;
  }
}

function pageDesign(
  doc: jsPDF,
  logo: Picture | null,
  title: string,
  profile: SalesProfile,
  date: string,
) {
  function header() {
    const logoShown = picture(doc, logo, margin, 12, 31, 17);
    const titleX = logoShown ? 52 : 49;
    if (!logoShown) {
      font(doc, 10, true, blue);
      doc.text("CSA MADIUN", margin, 20);
    }
    font(doc, 16, true);
    const titleLines = shorten(
      doc,
      wrap(doc, title, right - titleX),
      2,
      right - titleX,
    );
    doc.text(titleLines, titleX, 18, { lineHeightFactor: 1.05 });
    font(doc, 9, false, muted);
    doc.text(
      "Dicetak " + date + " WIB",
      titleX,
      titleLines.length === 2 ? 30 : 26,
    );
    doc.setFillColor(blue);
    doc.rect(margin, 33, inner, 0.75, "F");
    return 39;
  }
  function addPage() {
    doc.addPage();
    return header();
  }
  function footers() {
    const phone = customerText(profile.phone);
    const contact = [customerText(profile.name), phone && "WA " + phone]
      .filter(Boolean)
      .join(" · ");
    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page++) {
      doc.setPage(page);
      doc.setDrawColor(rule);
      doc.line(margin, 277, right, 277);
      font(doc, 8, true, blue);
      if (contact)
        doc.text(
          shorten(doc, wrap(doc, "Hubungi: " + contact, 150), 1, 150),
          margin,
          282,
        );
      font(doc, 7.5, false, muted);
      doc.text(
        "Harga & ketersediaan stok dapat berubah sewaktu-waktu.",
        margin,
        287,
      );
      doc.text(`Hal. ${page} / ${pageCount}`, right, 287, { align: "right" });
    }
  }
  return { header, addPage, footers };
}

type Column = { label: string; width: number; align?: "right" };
function writeTable(
  doc: jsPDF,
  columns: Column[],
  rows: string[][],
  start: number,
  addPage: () => number,
) {
  const height = 3.05;
  let y = start;
  const columnOffsets = columns.map(
    (_, index) =>
      margin + columns.slice(0, index).reduce((n, c) => n + c.width, 0),
  );
  const headings = () => {
    font(doc, 7.7, true, "#ffffff");
    doc.setFillColor(blue);
    doc.rect(margin, y, inner, 8, "F");
    columns.forEach(({ label, width, align }, i) => {
      const x = columnOffsets[i];
      doc.text(label, align === "right" ? x + width - 2 : x + 2, y + 5, {
        align,
      });
    });
    y += 8;
  };
  headings();
  rows.forEach((row, index) => {
    font(doc, 8);
    const cells = row.map((value, i) =>
      value
        .split("\n")
        .flatMap((text) => wrap(doc, text, columns[i].width - 4)),
    );
    const lineCount = Math.max(1, ...cells.map((cell) => cell.length));
    let line = 0;
    while (line < lineCount) {
      if (y + 8.6 > bodyEnd) {
        y = addPage();
        headings();
      }
      const chunk = Math.min(
        lineCount - line,
        Math.floor((bodyEnd - y - 3) / height),
      );
      const rowHeight = Math.max(8.6, chunk * height + 3);
      doc.setFillColor(index % 2 ? "#f3f7fb" : "#ffffff");
      doc.rect(margin, y, inner, rowHeight, "F");
      font(doc, 8);
      cells.forEach((cell, i) => {
        const { width, align } = columns[i];
        const x = columnOffsets[i];
        cell
          .slice(line, line + chunk)
          .forEach((text, at) =>
            doc.text(
              text,
              align === "right" ? x + width - 2 : x + 2,
              y + 4.2 + at * height,
              { align },
            ),
          );
      });
      y += rowHeight;
      line += chunk;
    }
  });
  return y;
}

const moneyPer = (
  amount: Parameters<typeof quoteMoney>[0],
  unit?: string | null,
) => quoteMoney(amount) + (unit ? " / " + unit : "");
const dash = "-";

function catalogEntry(
  { p, q }: CatalogPdfItem,
  noPrices: boolean,
  includeTiers: boolean,
) {
  const unit = customerText(p.unit, p);
  const pack = customerText(q.convertedUnit, p);
  const tiers =
    !noPrices && includeTiers
      ? p.price_tiers
          .filter((tier) => tier.is_active)
          .flatMap((tier) => {
            const prices = tierPrices(p, tier);
            if (prices.base === null && prices.pack === null) return [];
            return [
              {
                label: customerText(tier.tier_label, p) || "Tier",
                base: prices.base === null ? dash : moneyPer(prices.base, unit),
                pack: prices.pack === null ? "" : moneyPer(prices.pack, pack),
              },
            ];
          })
      : [];
  return {
    name: customerName(p),
    brand: customerText(p.brand, p),
    packaging: customerText(cleanPackaging(p.packaging_info), p),
    base: noPrices ? "" : moneyPer(q.effectiveNett, unit),
    pack:
      !noPrices && q.convertedUnitPrice !== null
        ? moneyPer(q.convertedUnitPrice, pack)
        : "",
    promo: !noPrices && q.promoActive ? "Promo aktif" : "",
    tiers,
  };
}

export async function renderCatalog(
  doc: jsPDF,
  input: {
    title: string;
    items: CatalogPdfItem[];
    profile: SalesProfile;
    layout: CatalogLayout;
    noPrices: boolean;
    includeTiers: boolean;
    imageUrl: (path: string | null) => string;
    progress: (text: string) => void;
  },
) {
  const { items, imageUrl, layout, noPrices, includeTiers, profile, progress } =
    input;
  const title = customerText(input.title) || "Katalog CSA Madiun";
  const date = printedDay.format(new Date());
  doc.setProperties({ title, author: "CSA Madiun" });
  const logo = await loadImageAsJpeg("/csa-logo.png", 240);
  const design = pageDesign(doc, logo, title, profile, date);
  const entries = items.map((item) =>
    catalogEntry(item, noPrices, includeTiers),
  );

  if (layout === "table") {
    const common: Column[] = [{ label: "No", width: 10 }];
    const columns: Column[] = noPrices
      ? [
          ...common,
          { label: "Produk & Kemasan", width: 141 },
          { label: "Brand", width: 31 },
        ]
      : [
          ...common,
          { label: "Produk & Kemasan", width: 53 },
          { label: "Harga/Satuan", width: 33, align: "right" },
          { label: "Harga/Kemasan", width: 35, align: "right" },
          { label: "Keterangan Promo/Tier", width: 51 },
        ];
    writeTable(
      doc,
      columns,
      entries.map((item, i) => {
        const info = [item.name, item.packaging].filter(Boolean).join("\n");
        return noPrices
          ? [String(i + 1), info, item.brand]
          : [
              String(i + 1),
              info,
              item.base,
              item.pack || dash,
              [
                item.promo,
                ...item.tiers.map(
                  (t) =>
                    t.label + ": " + t.base + (t.pack ? " · " + t.pack : ""),
                ),
              ]
                .filter(Boolean)
                .join("\n"),
            ];
      }),
      design.header(),
      design.addPage,
    );
  } else {
    const images: (Picture | null)[] = [];
    let loaded = 0;
    for (let at = 0; at < items.length; at += 4) {
      await Promise.all(
        items.slice(at, at + 4).map(async ({ p }, i) => {
          images[at + i] = await loadImageAsJpeg(imageUrl(p.image_path), 420);
          progress(`Memuat foto ${++loaded}/${items.length}…`);
        }),
      );
    }
    design.header();
    const appendix: string[][] = [];
    const cardWidth = 88;
    entries.forEach((item, i) => {
      if (i > 0 && i % 6 === 0) design.addPage();
      const x = margin + (i % 2) * 94;
      const y = 39 + Math.floor((i % 6) / 2) * 78;
      doc.setDrawColor(rule);
      doc.roundedRect(x, y, cardWidth, 74, 2, 2);
      const imageHeight = noPrices ? 49 : 34;
      const imageY = y + 3;
      if (!picture(doc, images[i], x + 3, imageY, cardWidth - 6, imageHeight)) {
        doc.setFillColor("#f1f4f8");
        doc.roundedRect(
          x + 3,
          imageY,
          cardWidth - 6,
          imageHeight,
          1.6,
          1.6,
          "F",
        );
        font(doc, 17, true, "#708398");
        const initials = item.brand
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((word) => word[0])
          .join("")
          .toUpperCase();
        doc.text(
          pdfText(initials || "CSA"),
          x + cardWidth / 2,
          imageY + imageHeight / 2 + 2,
          { align: "center" },
        );
      }
      const textX = x + 4;
      let baseline = imageY + imageHeight + 4;
      font(doc, 8, true, blue);
      doc.text(shorten(doc, wrap(doc, item.brand, 80), 1, 80), textX, baseline);
      font(doc, 10, true);
      const name = shorten(doc, wrap(doc, item.name, 80), 2, 80);
      name.forEach((line) => {
        baseline += 4;
        doc.text(line, textX, baseline);
      });
      if (item.packaging) {
        font(doc, 7.6, false, muted);
        baseline += 3.7;
        doc.text(
          shorten(doc, wrap(doc, item.packaging, 80), 1, 80),
          textX,
          baseline,
        );
      }
      if (noPrices) return;
      font(doc, 8.3, true);
      const mainPrice = [
        item.promo ? "Promo " + item.base : item.base,
        item.pack,
      ]
        .filter(Boolean)
        .join(" · ");
      const priceLines = shorten(doc, wrap(doc, mainPrice, 80), 2, 80);
      priceLines.forEach((line) => {
        baseline += 3.65;
        doc.text(line, textX, baseline);
      });
      if (!item.tiers.length) return;
      font(doc, 7.2, false, muted);
      const tierLines = item.tiers.flatMap((tier) =>
        wrap(
          doc,
          tier.label + ": " + tier.base + (tier.pack ? " · " + tier.pack : ""),
          80,
        ),
      );
      if (baseline + 3.25 * tierLines.length <= y + 71) {
        tierLines.forEach((line) => {
          baseline += 3.25;
          doc.text(line, textX, baseline);
        });
      } else {
        doc.text("Harga tier di lampiran", textX, baseline + 3.25);
        appendix.push(
          ...item.tiers.map((tier) => [
            item.name,
            tier.label,
            tier.base,
            tier.pack || dash,
          ]),
        );
      }
    });
    if (appendix.length) {
      const y = design.addPage();
      font(doc, 12, true, blue);
      doc.text("Lampiran Harga Tier Qty", margin, y + 3);
      writeTable(
        doc,
        [
          { label: "Produk", width: 59 },
          { label: "Skema", width: 47 },
          { label: "Harga/Satuan", width: 37, align: "right" },
          { label: "Harga/Kemasan", width: 39, align: "right" },
        ],
        appendix,
        y + 8,
        design.addPage,
      );
    }
  }
  design.footers();
}

export async function renderOffer(
  doc: jsPDF,
  input: {
    shop: string;
    profile: SalesProfile;
    lines: PricedQuoteLine[];
    total: Parameters<typeof quoteMoney>[0];
  },
) {
  const date = printedDay.format(new Date());
  const title = "PENAWARAN HARGA";
  doc.setProperties({ title, author: "CSA Madiun" });
  const design = pageDesign(
    doc,
    await loadImageAsJpeg("/csa-logo.png", 240),
    title,
    input.profile,
    date,
  );
  let y = design.header();
  font(doc, 9, true);
  const shop = customerText(input.shop);
  if (shop) {
    const lines = shorten(doc, wrap(doc, "Kepada: " + shop, inner), 2, inner);
    doc.text(lines, margin, y + 2);
    y += lines.length * 4 + 1;
  }
  font(doc, 8.5, false, muted);
  doc.text("Tanggal: " + date + " WIB", margin, y + 3);
  y = writeTable(
    doc,
    [
      { label: "No", width: 10 },
      { label: "Nama Produk & Skema/Kemasan", width: 62 },
      { label: "Qty", width: 32, align: "right" },
      { label: "Harga Nett", width: 37, align: "right" },
      { label: "Subtotal", width: 41, align: "right" },
    ],
    input.lines.map(
      ({ item, product, tier, unit, alternateQty, nett, subtotal }, i) => [
        String(i + 1),
        [
          customerName(product),
          customerText(tier?.tier_label, product),
          customerText(cleanPackaging(product.packaging_info), product),
        ]
          .filter(Boolean)
          .join("\n"),
        quoteCount(item.qty) +
          " " +
          customerText(unit, product) +
          (alternateQty ? "\n(" + customerText(alternateQty) + ")" : ""),
        moneyPer(nett, customerText(unit, product)),
        quoteMoney(subtotal),
      ],
    ),
    y + 8,
    design.addPage,
  );
  if (y + 28 > bodyEnd) y = design.addPage();
  doc.setFillColor("#e9f3ff");
  doc.roundedRect(margin, y + 4, inner, 13, 2, 2, "F");
  font(doc, 12, true, blue);
  doc.text("Total Estimasi", margin + 4, y + 12.5);
  doc.text(quoteMoney(input.total), right - 4, y + 12.5, { align: "right" });
  font(doc, 8, false, muted);
  doc.text(
    "Konfirmasi harga akhir dan ketersediaan sebelum pemesanan.",
    margin,
    y + 23,
  );
  design.footers();
}

export function pdfFilename(prefix: "Katalog" | "Penawaran", title: string) {
  const slug = customerText(title)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "");
  const subject = slug
    .replace(new RegExp("^" + prefix + "(?:-|$)", "i"), "")
    .slice(0, 75)
    .replace(/-$/, "");
  return [prefix, subject, "CSA-Madiun.pdf"].filter(Boolean).join("-");
}
