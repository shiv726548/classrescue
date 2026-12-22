import React from "react";
import {
  LayoutDashboard,
  CalendarDays,
  History,
  MessageSquareText,
  HelpCircle,
  LogOut,
  ShieldCheck,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "timetable", label: "Timetable", Icon: CalendarDays },
  { id: "history", label: "History", Icon: History },
  { id: "notices", label: "Notices", Icon: MessageSquareText },
  { id: "help", label: "Help", Icon: HelpCircle },
];

export default function Sidebar({ activeView, onSelect, onLogout, historyCount = 0, busy = false }) {
  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex md:flex-col md:w-60 md:shrink-0 md:fixed md:inset-y-0 md:left-0 bg-white border-r border-slate-200 z-30"
      >
        <div className="px-5 py-4 flex items-center gap-3 border-b border-slate-100">
          <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-semibold text-slate-900 tracking-tight leading-tight">
              ClassRescue
            </div>
            <div className="text-[11px] text-slate-500">Timetable Coordinator</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                aria-current={active ? "page" : undefined}
                className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-50 text-indigo-700 shadow-sm ring-1 ring-indigo-100"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? "text-indigo-600" : "text-slate-400"}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </span>
                {id === "history" && historyCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {historyCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onLogout}
            disabled={busy}
            className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-45 transition"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-1 py-1.5 shadow-[0_-2px_10px_rgba(15,23,42,0.06)]"
      >
        <div className="grid grid-cols-6 gap-0.5">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 px-0.5 text-[10px] font-medium transition ${
                  active ? "text-indigo-700 bg-indigo-50" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? "text-indigo-600" : "text-slate-400"}`}
                  aria-hidden="true"
                />
                <span className="truncate max-w-full">{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onLogout}
            disabled={busy}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 px-0.5 text-[10px] font-medium text-slate-500 hover:text-red-600 disabled:opacity-45 transition"
          >
            <LogOut className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </nav>
    </>
  );
}
