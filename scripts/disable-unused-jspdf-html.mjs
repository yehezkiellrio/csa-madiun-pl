import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const root = dirname(require.resolve("jspdf/package.json"));

// Webpack resolves even the unused jsPDF.html() branch. Remove its optional
// renderer imports from the pinned distro, leaving native PDF drawing intact.
const message = "HTML rendering is disabled. Use native jsPDF drawing.";
const browserFallback = `Promise.reject(new Error("${message}"))`;
const nodeFallback = `(()=>{throw new Error("${message}")})()`;
for (const [file, replacements] of [
  ["jspdf.es.min.js", [['import("html2canvas")', browserFallback]]],
  [
    "jspdf.node.min.js",
    [
      ['require("html2canvas")', nodeFallback],
      ['require(["html2canvas"],t)', nodeFallback],
    ],
  ],
]) {
  const path = join(root, "dist", file);
  const original = readFileSync(path, "utf8");
  let source = original;
  for (const [optionalImport, fallback] of replacements) {
    if (!source.includes(optionalImport) && !source.includes(fallback)) {
      throw new Error(
        "Unexpected jsPDF build in " + file + ". Check the locked version.",
      );
    }
    source = source.replaceAll(optionalImport, fallback);
  }
  if (source !== original) writeFileSync(path, source);
}
