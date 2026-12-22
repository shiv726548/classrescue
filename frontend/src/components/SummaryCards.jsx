import React from "react";
import { CalendarCheck2, RefreshCw, ArrowRightLeft, AlertTriangle } from "lucide-react";

export default function SummaryCards({ timetable = [] }) {
  const total = timetable.length;
  const changed = timetable.filter((e) => e.status === "changed").length;
  const moved = timetable.filter((e) => e.status === "moved").length;
  const unresolved = timetable.filter((e) => e.status === "unresolved").length;

  const cards = [
    {
      label: "Classes today",
      value: total,
      sub: "SY-A & SY-B",
      Icon: CalendarCheck2,
      iconWrap: "bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100",
      valueColor: "text-slate-900",
    },
    {
      label: "Changed",
      value: changed,
      sub: "Faculty or room swapped",
      Icon: RefreshCw,
      iconWrap: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
      valueColor: changed > 0 ? "text-amber-700" : "text-slate-900",
    },
    {
      label: "Moved",
      value: moved,
      sub: "Shifted to later slot",
      Icon: ArrowRightLeft,
      iconWrap: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
      valueColor: moved > 0 ? "text-blue-700" : "text-slate-900",
    },
    {
      label: "Unresolved",
      value: unresolved,
      sub: unresolved > 0 ? "Needs coordinator" : "All clashes cleared",
      Icon: AlertTriangle,
      iconWrap:
        unresolved > 0
          ? "bg-red-50 text-red-700 ring-1 ring-red-200"
          : "bg-slate-100 text-slate-500 ring-1 ring-slate-200",
      valueColor: unresolved > 0 ? "text-red-700" : "text-slate-900",
    },
  ];

  return (
    <section aria-label="Today summary" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {cards.map(({ label, value, sub, Icon, iconWrap, valueColor }) => (
        <div
          key={label}
          className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex items-start justify-between gap-3 transition hover:shadow-md"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className={`text-2xl font-bold tracking-tight mt-1 ${valueColor}`}>{value}</p>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">{sub}</p>
          </div>
          <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${iconWrap}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
      ))}
    </section>
  );
}
