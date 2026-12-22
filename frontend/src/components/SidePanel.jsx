import React from "react";
import {
  Send,
  Loader2,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowRightLeft,
  RefreshCw,
  HelpCircle,
  WifiOff,
  Check,
  X,
  Info,
} from "lucide-react";

const EXAMPLES = [
  "Patil sir is on leave after 11",
  "Lab 2 PCs are down today",
  "Deshmukh sir is also absent",
];

function ChangeStatusPill({ status }) {
  if (status === "moved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 text-blue-800 border border-blue-200 px-2 py-0.5 text-[11px] font-medium">
        <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
        Moved
      </span>
    );
  }
  if (status === "unresolved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 text-red-800 border border-red-200 px-2 py-0.5 text-[11px] font-medium">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        Cannot be fixed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 text-[11px] font-medium">
      <RefreshCw className="h-3 w-3" aria-hidden="true" />
      Changed
    </span>
  );
}

export default function SidePanel({
  message,
  onMessageChange,
  onSubmit,
  onPickExample,
  onPickOption,
  preview,
  loading,
  applying,
  error,
  onApply,
  onDiscard,
}) {
  const remaining = 300 - message.length;

  function handleKeyDown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      if (!loading && message.trim()) {
        onSubmit(message);
      }
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    if (!loading && message.trim()) {
      onSubmit(message);
    }
  }

  const parsed = preview?.parsed;
  const solution = preview?.solution;

  return (
    <aside aria-label="Disruption assistant panel" className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Report a disruption
          </h2>
          <span className="text-[11px] text-slate-400">Preview before applying</span>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-3">
          <div>
            <label htmlFor="disruption-message" className="sr-only">
              Disruption message
            </label>
            <textarea
              id="disruption-message"
              rows={3}
              maxLength={300}
              value={message}
              onChange={(e) => onMessageChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder='e.g. "Patil sir is on leave after 11"'
              className="w-full rounded-xl border border-slate-300 bg-slate-50/40 focus:bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 resize-none focus:border-indigo-500 transition"
            />
            <div className="flex items-center justify-between mt-1 text-[11px] text-slate-400">
              <span>Ctrl+Enter to preview</span>
              <span className={remaining < 30 ? "text-amber-600 font-medium" : ""}>
                {remaining} left
              </span>
            </div>
          </div>

          {/* 3 Example chips */}
          <div className="flex flex-wrap gap-1.5" aria-label="Example messages">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => onPickExample(ex)}
                className="text-xs rounded-full border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 text-slate-600 px-2.5 py-1 transition"
              >
                {ex}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading || !message.trim()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium py-2.5 px-4 transition"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            {loading ? "Checking schedule..." : "Preview fix"}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Preview / Result Card */}
      {preview && parsed && (
        <div
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4"
          aria-live="polite"
        >
          {/* Header: What I understood + offline parser badge */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                What I understood
              </h3>
              {parsed.parser_source === "offline" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 text-[11px] font-medium">
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                  offline parser
                </span>
              )}
            </div>

            {parsed.intent === "disruption" && (
              <div className="space-y-1.5">
                {parsed.events.map((ev, i) => (
                  <div
                    key={`${ev.type}-${ev.name}-${i}`}
                    className="rounded-lg bg-indigo-50/70 border border-indigo-100 px-3 py-2 text-sm text-indigo-950"
                  >
                    <span className="font-semibold">{ev.name}</span>{" "}
                    <span className="text-indigo-700">({ev.type})</span> unavailable{" "}
                    <span className="font-medium">
                      {ev.from_slot === ev.to_slot
                        ? ev.from_slot
                        : `${ev.from_slot} to ${ev.to_slot}`}
                    </span>
                  </div>
                ))}
                {parsed.assumed_full_day && (
                  <p className="flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    No time was given, so I assumed the whole day (10-11 to 12-1).
                  </p>
                )}
              </div>
            )}

            {parsed.intent === "unclear" && (
              <div className="space-y-2.5">
                <div className="flex items-start gap-2 text-sm text-slate-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
                  <HelpCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{parsed.question || "Could you clarify which teacher or room?"}</span>
                </div>
                {parsed.options?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {parsed.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onPickOption(opt)}
                        className="rounded-full border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-medium px-3 py-1 transition"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {parsed.intent === "unrelated" && (
              <div className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                {parsed.question || "That doesn't look like a timetable disruption."}
              </div>
            )}
          </div>

          {/* Solution Preview */}
          {solution && (
            <>
              {solution.broken_earlier_fixes?.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    An earlier fix was broken by this disruption and re-evaluated:{" "}
                    <strong>{solution.broken_earlier_fixes.join(", ")}</strong>.
                  </span>
                </div>
              )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Affected classes &amp; proposed changes
                </h3>
                {solution.changes.length === 0 ? (
                  <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                    No scheduled classes are affected by this unavailability.
                  </p>
                ) : (
                  solution.changes.map((ch) => (
                    <div
                      key={ch.entry_id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {ch.class_name} · {ch.subject}
                          </div>
                          {ch.repaired_earlier_fix && (
                            <span className="text-[11px] font-medium text-amber-700">
                              Repaired earlier fix
                            </span>
                          )}
                        </div>
                        <ChangeStatusPill status={ch.status} />
                      </div>

                      {ch.status !== "unresolved" ? (
                        <div className="text-xs text-slate-700 space-y-1">
                          {ch.old_slot !== ch.new_slot && (
                            <div>
                              Time:{" "}
                              <span className="line-through text-slate-400">{ch.old_slot}</span>{" "}
                              → <strong className="text-blue-800">{ch.new_slot}</strong>
                            </div>
                          )}
                          {ch.old_teacher !== ch.new_teacher && (
                            <div>
                              Faculty:{" "}
                              <span className="line-through text-slate-400">{ch.old_teacher}</span>{" "}
                              → <strong className="text-slate-900">{ch.new_teacher}</strong>
                            </div>
                          )}
                          {ch.old_room !== ch.new_room && (
                            <div>
                              Room:{" "}
                              <span className="line-through text-slate-400">{ch.old_room}</span>{" "}
                              → <strong className="text-slate-900">{ch.new_room}</strong>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-red-800 font-medium">
                          Original slot {ch.old_slot} ({ch.old_teacher}, {ch.old_room}) — no valid substitute available.
                        </div>
                      )}

                      <p className="text-xs text-slate-600 leading-relaxed">{ch.reason}</p>

                      {ch.rejection_reasons?.length > 0 && (
                        <details className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-2.5 py-2">
                          <summary className="cursor-pointer font-medium">
                            Why every candidate was rejected
                          </summary>
                          <ul className="mt-1.5 space-y-0.5 font-mono text-[11px] whitespace-pre-wrap">
                            {ch.rejection_reasons.map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Clash check list */}
              {solution.valid ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-1.5">
                  <div className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    Clash check passed
                  </div>
                  <ul className="space-y-1 text-xs text-emerald-800">
                    {solution.clash_checks.map((item) => (
                      <li key={item} className="flex items-start gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-1">
                  <div className="text-xs font-semibold text-red-900">Clash check failed</div>
                  <ul className="list-disc pl-4 text-xs text-red-700">
                    {solution.validation_errors.map((e, idx) => (
                      <li key={idx}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Apply / Discard */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onApply}
                  disabled={applying || !solution.valid || !preview.preview_id}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium py-2.5 px-4 transition"
                >
                  {applying ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  )}
                  {applying ? "Applying..." : "Apply"}
                </button>
                <button
                  type="button"
                  onClick={onDiscard}
                  disabled={applying}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium py-2.5 px-4 transition"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  Discard
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
