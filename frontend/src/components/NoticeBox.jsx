import React, { useState } from "react";
import { Copy, Check, MessageCircle } from "lucide-react";

export default function NoticeBox({ text, isPreview }) {
  const [copied, setCopied] = useState(false);

  if (!text) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;

  return (
    <section
      aria-label="WhatsApp notice"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          WhatsApp Notice
        </h2>
        {isPreview && (
          <span className="text-[11px] font-medium rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5">
            Preview
          </span>
        )}
      </div>

      <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
        {text}
      </pre>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium px-3 py-2 transition"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copied ? "Copied!" : "Copy"}
        </button>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-3 py-2 transition"
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Share on WhatsApp
        </a>
      </div>
    </section>
  );
}
