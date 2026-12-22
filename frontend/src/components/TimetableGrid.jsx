import React from "react";
import {
  CheckCircle2,
  RefreshCw,
  ArrowRightLeft,
  AlertTriangle,
  FlaskConical,
  BookOpen,
  User,
  MapPin,
  Clock,
} from "lucide-react";

const STATUS_META = {
  unchanged: {
    label: "Unchanged",
    Icon: CheckCircle2,
    card: "bg-white border-slate-200",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    iconColor: "text-slate-500",
  },
  changed: {
    label: "Changed",
    Icon: RefreshCw,
    card: "bg-amber-50/70 border-amber-300",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    iconColor: "text-amber-700",
  },
  moved: {
    label: "Moved",
    Icon: ArrowRightLeft,
    card: "bg-blue-50/70 border-blue-300",
    badge: "bg-blue-100 text-blue-800 border-blue-200",
    iconColor: "text-blue-700",
  },
  unresolved: {
    label: "Cannot be fixed",
    Icon: AlertTriangle,
    card: "bg-red-50/70 border-red-300",
    badge: "bg-red-100 text-red-800 border-red-200",
    iconColor: "text-red-700",
  },
};

function ClassCard({ entry, isPreviewAffected, isRecentlyChanged }) {
  const meta = STATUS_META[entry.status] || STATUS_META.unchanged;
  const StatusIcon = meta.Icon;
  const teacherChanged = entry.teacher !== entry.orig_teacher;
  const roomChanged = entry.room !== entry.orig_room;
  const slotChanged = entry.slot !== entry.orig_slot;

  return (
    <article
      className={`rounded-xl border p-3.5 shadow-sm transition ${meta.card} ${
        isPreviewAffected ? "ring-2 ring-indigo-400 ring-offset-1" : ""
      } ${isRecentlyChanged ? "animate-soft-highlight" : ""}`}
      aria-label={`${entry.class_name} ${entry.subject}, ${meta.label}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {entry.is_lab ? (
            <FlaskConical className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
          ) : (
            <BookOpen className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
          )}
          <h3 className="font-semibold text-slate-900 text-sm truncate">
            {entry.subject}
          </h3>
        </div>
        <span
          className={`inline-flex items-center gap-1 shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badge}`}
        >
          <StatusIcon className={`h-3 w-3 ${meta.iconColor}`} aria-hidden="true" />
          <span>{meta.label}</span>
        </span>
      </div>

      <div className="space-y-1.5 text-xs text-slate-700">
        {slotChanged && (
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-blue-600 shrink-0" aria-hidden="true" />
            <span className="line-through text-slate-400">{entry.orig_slot}</span>
            <span className="font-medium text-blue-800">{entry.slot}</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 flex-wrap">
          <User className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          {teacherChanged ? (
            <>
              <span className="line-through text-slate-400">{entry.orig_teacher}</span>
              <span className="font-semibold text-slate-900">{entry.teacher}</span>
            </>
          ) : (
            <span className={entry.status === "unresolved" ? "font-medium text-red-800" : ""}>
              {entry.teacher}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          {roomChanged ? (
            <>
              <span className="line-through text-slate-400">{entry.orig_room}</span>
              <span className="font-semibold text-slate-900">{entry.room}</span>
            </>
          ) : (
            <span>{entry.room}</span>
          )}
        </div>
      </div>

      {isPreviewAffected && (
        <div className="mt-2 pt-2 border-t border-indigo-200/80 text-[11px] font-medium text-indigo-700">
          Affected in current preview (not applied yet)
        </div>
      )}

      {entry.reason && entry.status !== "unchanged" && (
        <p className="mt-2 pt-2 border-t border-black/5 text-[11px] leading-relaxed text-slate-600">
          {entry.reason}
        </p>
      )}
    </article>
  );
}

export default function TimetableGrid({
  slots,
  slotLabels,
  classes,
  timetable,
  extraAvailability,
  unavailability,
  previewAffectedIds = [],
  recentlyChangedIds = [],
}) {
  const affectedSet = new Set(previewAffectedIds);
  const recentSet = new Set(recentlyChangedIds);

  const teacherUnavailEntries = Object.entries(unavailability?.teachers || {});
  const roomUnavailEntries = Object.entries(unavailability?.rooms || {});

  return (
    <section aria-label="Timetable grid" className="space-y-4">
      {/* Status legend */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-500 font-medium mr-1">States:</span>
        {Object.entries(STATUS_META).map(([key, meta]) => {
          const Icon = meta.Icon;
          return (
            <span
              key={key}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${meta.badge}`}
            >
              <Icon className={`h-3 w-3 ${meta.iconColor}`} aria-hidden="true" />
              {meta.label}
            </span>
          );
        })}
      </div>

      {/* Responsive timetable grid */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th
                scope="col"
                className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500 px-4 py-3 w-36"
              >
                Time Slot
              </th>
              {classes.map((cls) => (
                <th
                  key={cls}
                  scope="col"
                  className="text-left text-xs font-semibold uppercase tracking-wide text-slate-700 px-4 py-3"
                >
                  {cls}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {slots.map((slot) => (
              <tr key={slot} className="align-top">
                <th scope="row" className="px-4 py-3.5 text-left font-normal bg-slate-50/50">
                  <div className="text-sm font-semibold text-slate-900">{slot}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {slotLabels[slot] || slot}
                  </div>
                </th>
                {classes.map((cls) => {
                  const entries = timetable.filter(
                    (e) => e.slot === slot && e.class_name === cls
                  );
                  return (
                    <td key={cls} className="px-4 py-3.5 min-w-[200px]">
                      {entries.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 px-3 py-5 text-center text-xs text-slate-400">
                          Free slot
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {entries.map((entry) => (
                            <ClassCard
                              key={entry.id}
                              entry={entry}
                              isPreviewAffected={affectedSet.has(entry.id)}
                              isRecentlyChanged={recentSet.has(entry.id)}
                            />
                          ))}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Extra availability & active disruptions strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
            Extra Substitute Availability
          </h2>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {Object.entries(extraAvailability?.teachers || {}).map(([name, win]) => (
              <span
                key={name}
                className="rounded-md bg-indigo-50 text-indigo-800 border border-indigo-100 px-2 py-0.5"
              >
                {name} {win}
              </span>
            ))}
            {Object.entries(extraAvailability?.rooms || {}).map(([name, win]) => (
              <span
                key={name}
                className="rounded-md bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5"
              >
                Room {name} {win}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
            Active Unavailability
          </h2>
          {teacherUnavailEntries.length === 0 && roomUnavailEntries.length === 0 ? (
            <p className="text-xs text-slate-400">No disruptions applied yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 text-xs">
              {teacherUnavailEntries.map(([name, slotsArr]) => (
                <span
                  key={`t-${name}`}
                  className="rounded-md bg-red-50 text-red-700 border border-red-200 px-2 py-0.5"
                >
                  {name}: {slotsArr.join(", ")}
                </span>
              ))}
              {roomUnavailEntries.map(([name, slotsArr]) => (
                <span
                  key={`r-${name}`}
                  className="rounded-md bg-red-50 text-red-700 border border-red-200 px-2 py-0.5"
                >
                  {name}: {slotsArr.join(", ")}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
