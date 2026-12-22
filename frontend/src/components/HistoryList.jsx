import React from "react";
import { History, WifiOff } from "lucide-react";

export default function HistoryList({ history }) {
  return (
    <section
      aria-label="Disruption history"
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
          <History className="h-4 w-4 text-slate-500" aria-hidden="true" />
          Applied today
        </h2>
        <span className="text-xs text-slate-500">{history.length}</span>
      </div>

      {history.length === 0 ? (
        <p className="text-xs text-slate-400 py-2">
          No disruptions applied yet. Submit a message to preview a fix.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {history.map((item) => {
            const timeStr = new Date(item.timestamp).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });
            return (
              <li
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>{timeStr}</span>
                  <div className="flex items-center gap-1.5">
                    {item.parser_source === "offline" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-1.5 py-0.5 text-[10px]">
                        <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                        offline
                      </span>
                    )}
                    <span>
                      {item.changes.length} change{item.changes.length === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
                <p className="text-xs font-medium text-slate-900">"{item.message}"</p>
                <p className="text-xs text-slate-600">{item.summary}</p>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
