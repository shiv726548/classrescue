from __future__ import annotations

from copy import deepcopy
from dataclasses import dataclass
from typing import Optional

from app.models import (
    ChangeRecord,
    DisruptionEvent,
    EXTRA_ROOM_AVAILABILITY,
    EXTRA_TEACHER_AVAILABILITY,
    ROOM_AVAIL_LABEL,
    ROOMS,
    SLOT_INDEX,
    SLOTS,
    Slot,
    SolutionResult,
    TEACHER_AVAIL_LABEL,
    TEACHERS,
    TimetableEntry,
    UnavailabilityState,
    expand_slot_range,
    is_classroom,
    is_lab_room,
)
from app.notice import build_notice


@dataclass(frozen=True)
class Candidate:
    slot: Slot
    teacher: str
    room: str
    is_unresolved: bool = False


def merge_unavailability(
    current: UnavailabilityState, events: list[DisruptionEvent]
) -> UnavailabilityState:
    teachers = {k: set(v) for k, v in current.teachers.items()}
    rooms = {k: set(v) for k, v in current.rooms.items()}
    for ev in events:
        slots = expand_slot_range(ev.from_slot, ev.to_slot)
        target = teachers if ev.type == "teacher" else rooms
        target.setdefault(ev.name, set()).update(slots)
    return UnavailabilityState(
        teachers={
            k: sorted(v, key=lambda s: SLOT_INDEX[s]) for k, v in sorted(teachers.items())
        },
        rooms={
            k: sorted(v, key=lambda s: SLOT_INDEX[s]) for k, v in sorted(rooms.items())
        },
    )


def _is_unavailable(
    unavail: UnavailabilityState, kind: str, name: str, slot: Slot
) -> bool:
    store = unavail.teachers if kind == "teacher" else unavail.rooms
    return slot in store.get(name, ())


def validate(
    timetable: list[TimetableEntry], unavailability: UnavailabilityState
) -> list[str]:
    """Independently verify timetable integrity. Returns a list of error strings (empty = valid)."""
    errors: list[str] = []
    seen_teacher: dict[tuple[str, str], str] = {}
    seen_room: dict[tuple[str, str], str] = {}
    seen_class: dict[tuple[str, str], str] = {}

    for entry in timetable:
        if entry.status == "unresolved":
            continue

        # Lab vs classroom rule
        if entry.is_lab and not is_lab_room(entry.room):
            errors.append(
                f"{entry.class_name} {entry.subject} is a lab session but assigned to classroom {entry.room}."
            )
        if not entry.is_lab and not is_classroom(entry.room):
            errors.append(
                f"{entry.class_name} {entry.subject} is a lecture but assigned to lab {entry.room}."
            )

        # Unavailability rule
        if _is_unavailable(unavailability, "teacher", entry.teacher, entry.slot):
            errors.append(
                f"{entry.class_name} {entry.subject} uses unavailable teacher {entry.teacher} at {entry.slot}."
            )
        if _is_unavailable(unavailability, "room", entry.room, entry.slot):
            errors.append(
                f"{entry.class_name} {entry.subject} uses unavailable room {entry.room} at {entry.slot}."
            )

        # Double-booking checks
        t_key = (entry.teacher, entry.slot)
        if t_key in seen_teacher:
            errors.append(
                f"Teacher clash: {entry.teacher} double-booked at {entry.slot} "
                f"({seen_teacher[t_key]} and {entry.class_name} {entry.subject})."
            )
        else:
            seen_teacher[t_key] = f"{entry.class_name} {entry.subject}"

        r_key = (entry.room, entry.slot)
        if r_key in seen_room:
            errors.append(
                f"Room clash: {entry.room} double-booked at {entry.slot} "
                f"({seen_room[r_key]} and {entry.class_name} {entry.subject})."
            )
        else:
            seen_room[r_key] = f"{entry.class_name} {entry.subject}"

        c_key = (entry.class_name, entry.slot)
        if c_key in seen_class:
            errors.append(
                f"Class clash: {entry.class_name} double-booked at {entry.slot} "
                f"({seen_class[c_key]} and {entry.subject})."
            )
        else:
            seen_class[c_key] = entry.subject

    return errors


def _teacher_allowed_in_slot(entry: TimetableEntry, teacher: str, slot: Slot) -> bool:
    # A class may keep its own teacher in its own slot.
    if slot == entry.slot and teacher == entry.teacher:
        return True
    if slot == entry.orig_slot and teacher == entry.orig_teacher:
        return True
    return slot in EXTRA_TEACHER_AVAILABILITY.get(teacher, ())


def _room_allowed_in_slot(entry: TimetableEntry, room: str, slot: Slot) -> bool:
    if entry.is_lab and not is_lab_room(room):
        return False
    if not entry.is_lab and not is_classroom(room):
        return False
    # A class may keep its own room in its own slot.
    if slot == entry.slot and room == entry.room:
        return True
    if slot == entry.orig_slot and room == entry.orig_room:
        return True
    return slot in EXTRA_ROOM_AVAILABILITY.get(room, ())


def _build_candidates_for_entry(
    entry: TimetableEntry,
    unavail: UnavailabilityState,
) -> list[Candidate]:
    """Generate ordered legal candidates (ignoring other entries' bookings, checked in backtracking).

    Order:
    1) Same time, different teacher/room
    2) Later slot (teacher and room free/eligible)
    3) UNRESOLVED
    """
    candidates: list[Candidate] = []
    start_idx = SLOT_INDEX[entry.slot]

    for idx in range(start_idx, len(SLOTS)):
        slot = SLOTS[idx]
        valid_teachers = [
            t
            for t in TEACHERS
            if _teacher_allowed_in_slot(entry, t, slot)
            and not _is_unavailable(unavail, "teacher", t, slot)
        ]
        valid_rooms = [
            r
            for r in ROOMS
            if _room_allowed_in_slot(entry, r, slot)
            and not _is_unavailable(unavail, "room", r, slot)
        ]
        # Prefer keeping current teacher/room first within the same slot.
        valid_teachers.sort(key=lambda t: (0 if t == entry.teacher else 1, t))
        valid_rooms.sort(key=lambda r: (0 if r == entry.room else 1, r))

        for t in valid_teachers:
            for r in valid_rooms:
                if slot == entry.slot and t == entry.teacher and r == entry.room:
                    continue
                candidates.append(Candidate(slot=slot, teacher=t, room=r))

    candidates.append(
        Candidate(slot=entry.slot, teacher=entry.teacher, room=entry.room, is_unresolved=True)
    )
    return candidates


def _explain_rejections(
    entry: TimetableEntry,
    fixed_entries: list[TimetableEntry],
    unavail: UnavailabilityState,
) -> list[str]:
    """Explain why no valid teacher/room candidate worked for an unresolved class."""
    reasons: list[str] = []
    start_idx = SLOT_INDEX[entry.slot]

    for idx in range(start_idx, len(SLOTS)):
        slot = SLOTS[idx]
        slot_label = "same slot" if slot == entry.slot else "later slot"
        reasons.append(f"Slot {slot} ({slot_label}):")

        # Check class conflict in later slot
        if slot != entry.slot:
            clash = next(
                (
                    e
                    for e in fixed_entries
                    if e.class_name == entry.class_name and e.slot == slot and e.status != "unresolved"
                ),
                None,
            )
            if clash:
                reasons.append(
                    f"  • {entry.class_name} already has {clash.subject} in {slot}."
                )
                continue

        # Check rooms
        compatible_rooms = [
            r for r in ROOMS if (is_lab_room(r) if entry.is_lab else is_classroom(r))
        ]
        ok_rooms: list[str] = []
        for r in compatible_rooms:
            if _is_unavailable(unavail, "room", r, slot):
                reasons.append(f"  • Room {r}: unavailable in {slot}.")
                continue
            if not _room_allowed_in_slot(entry, r, slot):
                avail = ROOM_AVAIL_LABEL.get(r)
                if avail:
                    reasons.append(f"  • Room {r}: extra availability is only {avail}.")
                else:
                    reasons.append(f"  • Room {r}: not listed in extra availability for {slot}.")
                continue
            r_clash = next(
                (e for e in fixed_entries if e.room == r and e.slot == slot and e.status != "unresolved"),
                None,
            )
            if r_clash:
                reasons.append(
                    f"  • Room {r}: occupied by {r_clash.class_name} {r_clash.subject}."
                )
                continue
            ok_rooms.append(r)

        # Check teachers
        ok_teachers: list[str] = []
        for t in TEACHERS:
            if _is_unavailable(unavail, "teacher", t, slot):
                reasons.append(f"  • {t}: unavailable in {slot}.")
                continue
            if not _teacher_allowed_in_slot(entry, t, slot):
                avail = TEACHER_AVAIL_LABEL.get(t)
                if avail:
                    reasons.append(f"  • {t}: extra availability is only {avail}.")
                else:
                    reasons.append(f"  • {t}: not listed in extra availability for {slot}.")
                continue
            t_clash = next(
                (
                    e
                    for e in fixed_entries
                    if e.teacher == t and e.slot == slot and e.status != "unresolved"
                ),
                None,
            )
            if t_clash:
                reasons.append(
                    f"  • {t}: already teaching {t_clash.class_name} {t_clash.subject} in {slot}."
                )
                continue
            ok_teachers.append(t)

        if not ok_teachers:
            reasons.append(f"  • No free eligible teacher in {slot}.")
        if not ok_rooms:
            kind = "lab" if entry.is_lab else "classroom"
            reasons.append(f"  • No free eligible {kind} in {slot}.")

    return reasons


def _build_reason(
    entry: TimetableEntry,
    cand: Candidate,
    teacher_loads_before: dict[str, int],
    repaired_earlier_fix: bool,
) -> str:
    if cand.is_unresolved:
        return "No free eligible teacher and room found in this or any later slot."

    parts: list[str] = []
    if repaired_earlier_fix:
        parts.append(f"Previous fix ({entry.teacher}, Room {entry.room}) became unavailable.")

    moved = cand.slot != entry.slot
    teacher_changed = cand.teacher != entry.teacher
    room_changed = cand.room != entry.room

    if moved:
        parts.append(f"Moved from {entry.slot} to later slot {cand.slot}.")

    if teacher_changed:
        avail_lbl = TEACHER_AVAIL_LABEL.get(cand.teacher, cand.slot)
        load = teacher_loads_before.get(cand.teacher, 0)
        parts.append(
            f"{cand.teacher} is free {avail_lbl}, has no other class in this slot, "
            f"and has the lightest load ({load} other class{'es' if load != 1 else ''} today)."
        )
    elif moved:
        avail_lbl = TEACHER_AVAIL_LABEL.get(cand.teacher, cand.slot)
        parts.append(f"{cand.teacher} is available {avail_lbl} and free in {cand.slot}.")

    if room_changed:
        avail_lbl = ROOM_AVAIL_LABEL.get(cand.room, cand.slot)
        kind = "lab" if entry.is_lab else "classroom"
        parts.append(f"Room {cand.room} is an available {kind} ({avail_lbl}) with no clash.")
    elif not teacher_changed and not moved:
        parts.append("Kept original assignment.")

    return " ".join(parts)


def solve_disruption(
    current_timetable: list[TimetableEntry],
    current_unavailability: UnavailabilityState,
    events: list[DisruptionEvent],
) -> SolutionResult:
    """Apply new disruption events cumulatively and re-solve affected classes with backtracking."""
    unavail = merge_unavailability(current_unavailability, events)
    working = [deepcopy(e) for e in current_timetable]

    # Identify all classes whose current assignment is now invalid or already unresolved
    affected_indices: list[int] = []
    broken_earlier_fixes: list[str] = []

    for i, entry in enumerate(working):
        teacher_bad = _is_unavailable(unavail, "teacher", entry.teacher, entry.slot)
        room_bad = _is_unavailable(unavail, "room", entry.room, entry.slot)
        if entry.status == "unresolved" or teacher_bad or room_bad:
            affected_indices.append(i)
            if entry.previously_fixed and entry.status != "unresolved":
                broken_earlier_fixes.append(entry.id)

    fixed_indices = [i for i in range(len(working)) if i not in affected_indices]
    fixed_entries = [working[i] for i in fixed_indices]

    # Precompute occupancy from untouched entries
    base_teacher_occ: set[tuple[str, str]] = set()
    base_room_occ: set[tuple[str, str]] = set()
    base_class_occ: set[tuple[str, str]] = set()
    base_teacher_load: dict[str, int] = {t: 0 for t in TEACHERS}

    for entry in fixed_entries:
        if entry.status == "unresolved":
            continue
        base_teacher_occ.add((entry.teacher, entry.slot))
        base_room_occ.add((entry.room, entry.slot))
        base_class_occ.add((entry.class_name, entry.slot))
        base_teacher_load[entry.teacher] = base_teacher_load.get(entry.teacher, 0) + 1

    candidates_map: dict[int, list[Candidate]] = {
        idx: _build_candidates_for_entry(working[idx], unavail)
        for idx in affected_indices
    }

    best_score: Optional[tuple] = None
    best_assignment: dict[int, Candidate] = {}

    def score_solution(assignment: dict[int, Candidate]) -> tuple:
        # Goals in order (lower tuple is better):
        # 1. Most classes fixed -> minimize unresolved count
        unresolved_count = sum(1 for c in assignment.values() if c.is_unresolved)
        # 2. Fewest changes to earlier fixes
        changed_earlier = sum(
            1
            for idx, c in assignment.items()
            if working[idx].previously_fixed
            and (
                c.is_unresolved
                or c.slot != working[idx].slot
                or c.teacher != working[idx].teacher
                or c.room != working[idx].room
            )
        )
        # 3. Fewest time moves
        time_moves = sum(
            1
            for idx, c in assignment.items()
            if (not c.is_unresolved) and c.slot != working[idx].slot
        )
        # 4. Teacher with the fewest classes today (prefer lighter load on assigned substitutes)
        loads = dict(base_teacher_load)
        for c in assignment.values():
            if not c.is_unresolved:
                loads[c.teacher] = loads.get(c.teacher, 0) + 1
        assigned_load_sum = sum(
            loads[c.teacher] for c in assignment.values() if not c.is_unresolved
        )
        max_load = max(loads.values()) if loads else 0
        # Gentle tie-breakers: keep own teacher/room, avoid extra room change
        swaps_teacher = sum(
            1
            for idx, c in assignment.items()
            if (not c.is_unresolved) and c.teacher != working[idx].teacher
        )
        swaps_room = sum(
            1
            for idx, c in assignment.items()
            if (not c.is_unresolved) and c.room != working[idx].room
        )
        # Deterministic lexical tie-break
        lex = tuple(
            (idx, c.is_unresolved, SLOT_INDEX[c.slot], c.teacher, c.room)
            for idx, c in sorted(assignment.items())
        )
        return (
            unresolved_count,
            changed_earlier,
            time_moves,
            max_load,
            assigned_load_sum,
            swaps_teacher,
            swaps_room,
            lex,
        )

    def backtrack(
        pos: int,
        cur_assignment: dict[int, Candidate],
        teacher_occ: set[tuple[str, str]],
        room_occ: set[tuple[str, str]],
        class_occ: set[tuple[str, str]],
    ) -> None:
        nonlocal best_score, best_assignment
        # Branch-and-bound pruning on unresolved count
        if best_score is not None:
            cur_unres = sum(1 for c in cur_assignment.values() if c.is_unresolved)
            if cur_unres > best_score[0]:
                return

        if pos == len(affected_indices):
            sc = score_solution(cur_assignment)
            if best_score is None or sc < best_score:
                best_score = sc
                best_assignment = dict(cur_assignment)
            return

        idx = affected_indices[pos]
        entry = working[idx]
        for cand in candidates_map[idx]:
            if cand.is_unresolved:
                cur_assignment[idx] = cand
                backtrack(pos + 1, cur_assignment, teacher_occ, room_occ, class_occ)
                del cur_assignment[idx]
                continue

            t_key = (cand.teacher, cand.slot)
            r_key = (cand.room, cand.slot)
            c_key = (entry.class_name, cand.slot)
            if t_key in teacher_occ or r_key in room_occ or c_key in class_occ:
                continue

            teacher_occ.add(t_key)
            room_occ.add(r_key)
            class_occ.add(c_key)
            cur_assignment[idx] = cand

            backtrack(pos + 1, cur_assignment, teacher_occ, room_occ, class_occ)

            del cur_assignment[idx]
            teacher_occ.remove(t_key)
            room_occ.remove(r_key)
            class_occ.remove(c_key)

    backtrack(0, {}, set(base_teacher_occ), set(base_room_occ), set(base_class_occ))

    # Build new timetable + change records
    changes: list[ChangeRecord] = []
    affected_entry_ids = [working[i].id for i in affected_indices]

    # Collect final non-affected + resolved entries for rejection explanations
    final_active_entries: list[TimetableEntry] = list(fixed_entries)
    for idx in affected_indices:
        cand = best_assignment[idx]
        if not cand.is_unresolved:
            tmp = deepcopy(working[idx])
            tmp.slot = cand.slot
            tmp.teacher = cand.teacher
            tmp.room = cand.room
            tmp.status = "moved" if cand.slot != working[idx].slot else "changed"
            final_active_entries.append(tmp)

    for idx in affected_indices:
        old_entry = current_timetable[idx]
        new_entry = working[idx]
        cand = best_assignment[idx]
        was_repaired = old_entry.id in broken_earlier_fixes

        if cand.is_unresolved:
            rejections = _explain_rejections(old_entry, final_active_entries, unavail)
            reason = _build_reason(old_entry, cand, base_teacher_load, was_repaired)
            new_entry.status = "unresolved"
            new_entry.reason = reason
            new_entry.rejection_reasons = rejections
            changes.append(
                ChangeRecord(
                    entry_id=old_entry.id,
                    class_name=old_entry.class_name,
                    subject=old_entry.subject,
                    status="unresolved",
                    old_slot=old_entry.slot,
                    new_slot=old_entry.slot,
                    old_teacher=old_entry.teacher,
                    new_teacher=old_entry.teacher,
                    old_room=old_entry.room,
                    new_room=old_entry.room,
                    reason=reason,
                    repaired_earlier_fix=was_repaired,
                    broken_from_teacher=old_entry.teacher if was_repaired else None,
                    broken_from_room=old_entry.room if was_repaired else None,
                    rejection_reasons=rejections,
                )
            )
        else:
            moved = cand.slot != old_entry.slot
            status: str = "moved" if moved else "changed"
            reason = _build_reason(old_entry, cand, base_teacher_load, was_repaired)
            new_entry.slot = cand.slot
            new_entry.teacher = cand.teacher
            new_entry.room = cand.room
            new_entry.status = status
            new_entry.previously_fixed = True
            new_entry.reason = reason
            new_entry.rejection_reasons = []
            changes.append(
                ChangeRecord(
                    entry_id=old_entry.id,
                    class_name=old_entry.class_name,
                    subject=old_entry.subject,
                    status=status,
                    old_slot=old_entry.slot,
                    new_slot=cand.slot,
                    old_teacher=old_entry.teacher,
                    new_teacher=cand.teacher,
                    old_room=old_entry.room,
                    new_room=cand.room,
                    reason=reason,
                    repaired_earlier_fix=was_repaired,
                    broken_from_teacher=old_entry.teacher if was_repaired else None,
                    broken_from_room=old_entry.room if was_repaired else None,
                )
            )

    # Independently validate the resulting timetable
    validation_errors = validate(working, unavail)
    clash_checks: list[str] = []
    if not validation_errors:
        clash_checks = [
            "No teacher double-booked in any slot",
            "No room double-booked in any slot",
            "No class double-booked in any slot",
            "Labs assigned only to lab rooms; lectures only to classrooms",
            "No unavailable teacher or room assigned",
        ]

    notice_text = build_notice(changes)

    return SolutionResult(
        timetable=working,
        unavailability=unavail,
        changes=changes,
        affected_entry_ids=affected_entry_ids,
        broken_earlier_fixes=broken_earlier_fixes,
        clash_checks=clash_checks,
        validation_errors=validation_errors,
        valid=len(validation_errors) == 0,
        notice_text=notice_text,
    )
