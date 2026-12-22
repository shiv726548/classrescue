from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

Slot = Literal["10-11", "11-12", "12-1"]
SLOTS: tuple[Slot, ...] = ("10-11", "11-12", "12-1")
SLOT_INDEX: dict[str, int] = {s: i for i, s in enumerate(SLOTS)}
SLOT_LABELS: dict[str, str] = {
    "10-11": "10:00 – 11:00 AM",
    "11-12": "11:00 AM – 12:00 PM",
    "12-1": "12:00 – 1:00 PM",
}

CLASSES: tuple[str, ...] = ("SY-A", "SY-B")
TEACHERS: tuple[str, ...] = ("Patil", "Kulkarni", "Joshi", "Deshmukh")
CLASSROOMS: tuple[str, ...] = ("301", "302", "303")
LABS: tuple[str, ...] = ("Lab 1", "Lab 2")
ROOMS: tuple[str, ...] = ("301", "302", "303", "Lab 1", "Lab 2")

# Extra availability: slots where a teacher or room may be used as a substitute / moved resource.
EXTRA_TEACHER_AVAILABILITY: dict[str, tuple[Slot, ...]] = {
    "Joshi": ("10-11", "11-12"),
    "Deshmukh": ("11-12", "12-1"),
    "Kulkarni": ("12-1",),
}
TEACHER_AVAIL_LABEL: dict[str, str] = {
    "Joshi": "10-12",
    "Deshmukh": "11-1",
    "Kulkarni": "12-1",
}

EXTRA_ROOM_AVAILABILITY: dict[str, tuple[Slot, ...]] = {
    "303": ("10-11", "11-12", "12-1"),
    "Lab 1": ("12-1",),
}
ROOM_AVAIL_LABEL: dict[str, str] = {
    "303": "10-1",
    "Lab 1": "12-1",
}


def is_lab_room(room: str) -> bool:
    return room in LABS


def is_classroom(room: str) -> bool:
    return room in CLASSROOMS


def expand_slot_range(from_slot: Slot, to_slot: Slot) -> list[Slot]:
    start = SLOT_INDEX[from_slot]
    end = SLOT_INDEX[to_slot]
    if end < start:
        start, end = end, start
    return list(SLOTS[start : end + 1])


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TimetableEntry(StrictModel):
    id: str
    class_name: str
    subject: str
    is_lab: bool
    # Original baseline values (never change after seed)
    orig_slot: Slot
    orig_teacher: str
    orig_room: str
    # Current active values (may be unchanged, changed, moved, or unresolved)
    slot: Slot
    teacher: str
    room: str
    status: Literal["unchanged", "changed", "moved", "unresolved"] = "unchanged"
    # Was this entry modified by an earlier applied disruption?
    previously_fixed: bool = False
    reason: Optional[str] = None
    rejection_reasons: list[str] = Field(default_factory=list)


class DisruptionEvent(StrictModel):
    type: Literal["teacher", "room"]
    name: str
    from_slot: Slot
    to_slot: Slot


class ParsedMessage(StrictModel):
    intent: Literal["disruption", "unclear", "unrelated"]
    events: list[DisruptionEvent] = Field(default_factory=list)
    question: Optional[str] = None
    options: list[str] = Field(default_factory=list)
    assumed_full_day: bool = False
    parser_source: Literal["gemini", "offline"] = "offline"


class ChangeRecord(StrictModel):
    entry_id: str
    class_name: str
    subject: str
    status: Literal["changed", "moved", "unresolved"]
    old_slot: Slot
    new_slot: Slot
    old_teacher: str
    new_teacher: str
    old_room: str
    new_room: str
    reason: str
    repaired_earlier_fix: bool = False
    broken_from_teacher: Optional[str] = None
    broken_from_room: Optional[str] = None
    rejection_reasons: list[str] = Field(default_factory=list)


class UnavailabilityState(StrictModel):
    # resource_name -> sorted list of unavailable slots
    teachers: dict[str, list[Slot]] = Field(default_factory=dict)
    rooms: dict[str, list[Slot]] = Field(default_factory=dict)


class SolutionResult(StrictModel):
    timetable: list[TimetableEntry]
    unavailability: UnavailabilityState
    changes: list[ChangeRecord]
    affected_entry_ids: list[str]
    broken_earlier_fixes: list[str]
    clash_checks: list[str]
    validation_errors: list[str]
    valid: bool
    notice_text: str


class HistoryItem(StrictModel):
    id: str
    timestamp: str
    message: str
    summary: str
    events: list[DisruptionEvent]
    changes: list[ChangeRecord]
    parser_source: Literal["gemini", "offline"]
    assumed_full_day: bool = False


def get_seed_timetable() -> list[TimetableEntry]:
    return [
        TimetableEntry(
            id="SY-A-DSA",
            class_name="SY-A",
            subject="DSA",
            is_lab=False,
            orig_slot="10-11",
            orig_teacher="Patil",
            orig_room="301",
            slot="10-11",
            teacher="Patil",
            room="301",
        ),
        TimetableEntry(
            id="SY-A-DBMS-LAB",
            class_name="SY-A",
            subject="DBMS Lab",
            is_lab=True,
            orig_slot="11-12",
            orig_teacher="Kulkarni",
            orig_room="Lab 2",
            slot="11-12",
            teacher="Kulkarni",
            room="Lab 2",
        ),
        TimetableEntry(
            id="SY-B-DSA",
            class_name="SY-B",
            subject="DSA",
            is_lab=False,
            orig_slot="11-12",
            orig_teacher="Patil",
            orig_room="302",
            slot="11-12",
            teacher="Patil",
            room="302",
        ),
        TimetableEntry(
            id="SY-B-MATHS",
            class_name="SY-B",
            subject="Maths",
            is_lab=False,
            orig_slot="12-1",
            orig_teacher="Joshi",
            orig_room="302",
            slot="12-1",
            teacher="Joshi",
            room="302",
        ),
    ]
