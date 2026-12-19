// src/components/workspace/PublishPanel.tsx
// Salin chapter sebagai teks polos untuk ditempel ke Webnovel.
"use client";

import { useMemo, useState } from "react";
import { Check, ClipboardCopy, Download } from "lucide-react";
import { countWords, publishProblems, toPublishText } from "@/lib/text";
import { lengthStatus } from "@/lib/story/length";

export function PublishPanel({ title, prose }: { title: string; prose: string }) {
  const [copied, setCopied] = useState(false);
  const text = useMemo(() => toPublishText(title, prose), [title, prose]);
  const problems = useMemo(() => publishProblems(text), [text]);
  const length = lengthStatus(countWords(prose));

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^\w\s-]/g, "").trim() || "chapter"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!prose.trim()) return null;
  return (
    <section className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/30 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-xs uppercase tracking-wider text-zinc-500">Terbitkan di Webnovel</p>
        <button
          onClick={() => void copy()}
          className="flex min-h-9 items-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-600"
        >
          {copied ? <Check size={13} /> : <ClipboardCopy size={13} />} {copied ? "Tersalin" : "Salin untuk Webnovel"}
        </button>
        <button
          onClick={download}
          className="flex min-h-9 items-center gap-1.5 rounded-md border border-zinc-700 px-3 text-xs text-zinc-300 hover:bg-zinc-800"
        >
          <Download size={13} /> .txt
        </button>
      </div>
      <p className={length.tone === "ok" ? "text-emerald-400" : "text-amber-300"}>{length.text}</p>
      {problems.map((p) => (
        <p key={p} className="text-amber-300">
          Periksa dulu: {p}
        </p>
      ))}
    </section>
  );
}
