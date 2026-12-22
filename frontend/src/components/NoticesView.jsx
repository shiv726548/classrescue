import React, { useState } from "react";
import { Copy, Check, MessageCircle, MessageSquareText } from "lucide-react";

function buildNoticeFromChanges(changes = []) {
  if (!changes.length) {
    return "ClassRescue Update: No timetable changes required.";
  }
  const slotLabels = {
    "10-11": "10:00 – 11:00 AM",
    "11-12": "11:00 AM – 12:00 PM",
    "12-1": "12:00 – 1:00 PM",
  };
  const lines = ["*ClassRescue Timetable Update*"];
  for (const ch of changes) {
    if (ch.status === "unresolved") {
      lines.push(
        `• ${ch.class_name} ${ch.subject} (${ch.old_slot}): to be confirmed by coordinator.`
      );
    } else if (ch.status === "moved") {
      const label = slotLabels[ch.new_slot] || ch.new_slot;
      lines.push(
        `• ${ch.class_name} ${ch.subject}: moved to ${ch.new_slot} (${label}), Room ${ch.new_room}, with ${ch.new_teacher}.`
      );
    } else {
      const parts = [];
      if (ch.new_teacher !== ch.old_teacher) parts.push(`faculty ${ch.new_teacher}`);
      if (ch.new_room !== ch.old_room) parts.push(`Room ${ch.new_room}`);
      const detail = parts.length ? parts.join(" and ") : `${ch.new_teacher}, Room ${ch.new_room}`;
      lines.push(`• ${ch.class_name} ${ch.subject} (${ch.new_slot}): ${detail}.`);
    }
  }
  return lines.join("\n");
}

function NoticeCard({ title, badge, timestamp, text }) {
  const [copied, setCopied] = useState(false);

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
    <article className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
          {badge && (
            <span className="rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 text-[11px] font-medium">
              {badge}
            </span>
          )}
        </div>
        {timestamp && <span className="text-xs text-slate-400">{timestamp}</span>}
      </div>

      <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3.5 leading-relaxed">
        {text}
      </pre>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium px-3.5 py-2 transition"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copied ? "Copied!" : "Copy text"}
        </button>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-3.5 py-2 transition"
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Share on WhatsApp
        </a>
      </div>
    </article>
  );
}

export default function NoticesView({ previewNoticeText, history = [], onGoToDashboard }) {
  const hasAny = Boolean(previewNoticeText) || history.length > 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">WhatsApp Notices</h2>
          <p className="text-sm text-slate-500">
            Ready-to-send student &amp; faculty updates built deterministically from applied changes.
          </p>
        </div>
      </div>

      {!hasAny ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center space-y-3">
          <div className="mx-auto h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">No notices generated yet</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Report and apply a timetable disruption from the Dashboard to generate a WhatsApp-ready announcement automatically.
          </p>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="inline-flex items-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium px-4 py-2 transition"
          >
            Go to Dashboard
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {previewNoticeText && (
            <NoticeCard
              title="Draft notice (current preview)"
              badge="Not applied yet"
              text={previewNoticeText}
            />
          )}

          {history.map((item, idx) => {
            const timeStr = new Date(item.timestamp).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });
            return (
              <NoticeCard
                key={item.id}
                title={item.summary}
                badge={idx === 0 ? "Latest applied" : undefined}
                timestamp={timeStr}
                text={buildNoticeFromChanges(item.changes)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
