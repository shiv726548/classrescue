import React from "react";
import {
  Undo2,
  RotateCcw,
  CalendarDays,
  Sparkles,
  WifiOff,
  UserCircle2,
  ShieldCheck,
} from "lucide-react";

export default function Header({
  canUndo,
  busy,
  onUndo,
  onReset,
  aiEnabled = false,
  lastParserSource = null,
  signedInUser = "Coordinator",
}) {
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const usingOffline = lastParserSource === "offline" || !aiEnabled;

  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="md:hidden h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 leading-tight truncate">
                ClassRescue
              </h1>
              <span
                className={`hidden sm:inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                  usingOffline
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
                title={
                  usingOffline
                    ? "Rule-based offline parser active"
                    : "Gemini AI parser active"
                }
              >
                {usingOffline ? (
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{usingOffline ? "Offline parser" : "Gemini AI"}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{today}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`sm:hidden inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
              usingOffline
                ? "bg-amber-50 text-amber-800 border-amber-200"
                : "bg-emerald-50 text-emerald-700 border-emerald-200"
            }`}
          >
            {usingOffline ? (
              <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
            ) : (
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            )}
            <span>{usingOffline ? "Offline" : "AI"}</span>
          </span>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo || busy}
            aria-label="Undo last applied change"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:hover:bg-white px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 shadow-sm transition"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Undo</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            disabled={busy}
            aria-label="Reset timetable to original schedule"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 shadow-sm transition"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <div
            className="hidden lg:flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
            aria-label="Signed-in user"
          >
            <UserCircle2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>{signedInUser}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
