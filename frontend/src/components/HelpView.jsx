import React from "react";
import {
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  ArrowRightLeft,
  AlertTriangle,
  ArrowRight,
  Clock,
} from "lucide-react";

const DEMO_MESSAGES = [
  {
    step: 1,
    text: "Patil sir is on leave after 11",
    expected: "SY-B DSA (11-12) reassigned to Deshmukh (lightest load). SY-A DSA stays unchanged.",
  },
  {
    step: 2,
    text: "Lab 2 PCs are down today",
    expected: "SY-A DBMS Lab moves to 12-1 in Lab 1 with Kulkarni. Fix 1 stays untouched.",
  },
  {
    step: 3,
    text: "Deshmukh sir is also absent",
    expected: "Assumed whole day. Fix 1 breaks and is repaired automatically with Joshi.",
  },
  {
    step: 4,
    text: "Joshi sir won't be coming",
    expected: "SY-B DSA and SY-B Maths become unresolved with full rejection reasons.",
  },
];

export default function HelpView({ extraAvailability, onTryExample }) {
  const teacherEntries = Object.entries(extraAvailability?.teachers || {});
  const roomEntries = Object.entries(extraAvailability?.rooms || {});

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Help &amp; Rules</h2>
        <p className="text-sm text-slate-500">
          How ClassRescue reads disruptions, resolves clashes, and keeps your timetable safe.
        </p>
      </div>

      {/* Core Principle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-indigo-700 font-semibold text-sm">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>AI reads, code decides</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Gemini only converts your message into structured JSON (who or which room is unavailable, and in which time slots). It never chooses substitutes and never modifies the timetable.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            If Gemini is unconfigured, times out after 8 seconds, or runs out of quota, the rule-based offline parser takes over automatically.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Solver priority order</span>
          </div>
          <ol className="text-sm text-slate-600 space-y-1 list-decimal list-inside">
            <li>Fix the most affected classes possible</li>
            <li>Keep earlier applied fixes intact</li>
            <li>Minimize moving classes to later slots</li>
            <li>Pick the eligible teacher with the lightest load today</li>
          </ol>
          <p className="text-xs text-slate-500">
            Labs can only use lab rooms; lectures only use classrooms. Every preview runs an independent clash validator before Apply is enabled.
          </p>
        </div>
      </div>

      {/* Status Legend */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Card status guide</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
              <CheckCircle2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Unchanged
            </span>
            <p className="text-slate-500">Class kept its original slot, faculty, and room.</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-1">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
              <RefreshCw className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
              Changed
            </span>
            <p className="text-amber-900/80">Same time slot, substitute faculty or room (old value struck through).</p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 space-y-1">
            <span className="inline-flex items-center gap-1 font-semibold text-blue-800">
              <ArrowRightLeft className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              Moved
            </span>
            <p className="text-blue-900/80">Shifted to a later free slot with a compatible room and teacher.</p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 space-y-1">
            <span className="inline-flex items-center gap-1 font-semibold text-red-800">
              <AlertTriangle className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
              Cannot be fixed
            </span>
            <p className="text-red-900/80">No valid candidate exists; marked &ldquo;to be confirmed by coordinator&rdquo;.</p>
          </div>
        </div>
      </div>

      {/* Extra Substitute Availability */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h3>Extra substitute availability (seed data)</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-500 uppercase tracking-wide text-[11px]">
              Faculty
            </div>
            {teacherEntries.map(([name, win]) => (
              <div
                key={name}
                className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-3 py-2"
              >
                <span className="font-medium text-slate-800">{name}</span>
                <span className="text-indigo-700 font-medium">{win}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold text-slate-500 uppercase tracking-wide text-[11px]">
              Rooms &amp; Labs
            </div>
            {roomEntries.map(([name, win]) => (
              <div
                key={name}
                className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-3 py-2"
              >
                <span className="font-medium text-slate-800">Room {name}</span>
                <span className="text-slate-700 font-medium">{win}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Demo Messages */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          4 sequential demo messages
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {DEMO_MESSAGES.map((demo) => (
            <div
              key={demo.step}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                  Step {demo.step}
                </span>
                <p className="text-sm font-medium text-slate-900">&ldquo;{demo.text}&rdquo;</p>
                <p className="text-xs text-slate-600 leading-relaxed">{demo.expected}</p>
              </div>
              <button
                type="button"
                onClick={() => onTryExample(demo.text)}
                className="self-start inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-medium px-2.5 py-1.5 transition"
              >
                Try on Dashboard
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
