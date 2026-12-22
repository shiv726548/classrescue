from __future__ import annotations

from app.models import ChangeRecord, SLOT_LABELS


def build_notice(changes: list[ChangeRecord]) -> str:
    """Build a short WhatsApp-ready announcement purely from structured changes."""
    if not changes:
        return "ClassRescue Update: No timetable changes required."

    lines = ["*ClassRescue Timetable Update*"]
    for ch in changes:
        slot_txt = ch.new_slot
        if ch.status == "unresolved":
            lines.append(
                f"• {ch.class_name} {ch.subject} ({ch.old_slot}): "
                "to be confirmed by coordinator."
            )
        elif ch.status == "moved":
            parts: list[str] = [f"moved to {slot_txt} ({SLOT_LABELS[slot_txt]})"]
            if ch.new_room != ch.old_room:
                parts.append(f"Room {ch.new_room}")
            else:
                parts.append(f"Room {ch.new_room}")
            if ch.new_teacher != ch.old_teacher:
                parts.append(f"with {ch.new_teacher}")
            else:
                parts.append(f"with {ch.new_teacher}")
            lines.append(f"• {ch.class_name} {ch.subject}: " + ", ".join(parts) + ".")
        else:
            updates: list[str] = []
            if ch.new_teacher != ch.old_teacher:
                updates.append(f"faculty {ch.new_teacher}")
            if ch.new_room != ch.old_room:
                updates.append(f"Room {ch.new_room}")
            detail = " and ".join(updates) if updates else f"{ch.new_teacher}, Room {ch.new_room}"
            lines.append(f"• {ch.class_name} {ch.subject} ({slot_txt}): {detail}.")

    return "\n".join(lines)
