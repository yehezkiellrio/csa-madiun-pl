"use client";
import { Download, Share } from "lucide-react";
import { useState } from "react";

export default function PdfActions({ file }: { file: File }) {
  const [error, setError] = useState("");
  let canShare = false;
  try {
    canShare = !!navigator.canShare?.({ files: [file] });
  } catch {}
  function download() {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function share() {
    setError("");
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError"))
        setError("PDF tidak dapat dibagikan. Gunakan Unduh PDF.");
    }
  }
  return (
    <>
      <div className="pdf-actions">
        <button className="primary" type="button" onClick={download}>
          <Download size={16} /> Unduh PDF
        </button>
        {canShare && (
          <button
            className="secondary"
            type="button"
            onClick={() => void share()}
          >
            <Share size={16} /> Share PDF
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
