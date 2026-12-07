"use client";
import { useEffect, useRef } from "react";
import type { Snapshot } from "../../lib/admin/data";
export type PanelProps = {
  data: Snapshot;
  run: (work: () => Promise<string>, refresh?: boolean) => Promise<void>;
};
export function Drop({
  label,
  accept,
  multiple = false,
  pick,
}: {
  label: string;
  accept: string;
  multiple?: boolean;
  pick: (f: File[]) => void;
}) {
  return (
    <label
      className="drop"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.currentTarget.closest("fieldset:disabled")) return;
        pick(Array.from(e.dataTransfer.files));
      }}
    >
      {label}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          pick(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
    </label>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="sheet"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <section className="sheetbody">
        <h2>{title}</h2>
        {children}
        <button type="button" className="secondary" onClick={close}>
          Tutup
        </button>
      </section>
    </dialog>
  );
}
