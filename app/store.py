from __future__ import annotations

import secrets
from collections import OrderedDict
from copy import deepcopy
from dataclasses import dataclass, field
from datetime import datetime, timezone

from app.models import (
    HistoryItem,
    ParsedMessage,
    SolutionResult,
    TimetableEntry,
    UnavailabilityState,
    get_seed_timetable,
)

MAX_SESSIONS = 200
MAX_UNDO_STACK = 25
MAX_HISTORY = 50
MAX_PREVIEWS_PER_SESSION = 20


@dataclass
class Snapshot:
    timetable: list[TimetableEntry]
    unavailability: UnavailabilityState
    history: list[HistoryItem]


@dataclass
class PendingPreview:
    preview_id: str
    base_version: int
    message: str
    parsed: ParsedMessage
    solution: SolutionResult


@dataclass
class SessionState:
    timetable: list[TimetableEntry] = field(default_factory=get_seed_timetable)
    unavailability: UnavailabilityState = field(default_factory=UnavailabilityState)
    history: list[HistoryItem] = field(default_factory=list)
    undo_stack: list[Snapshot] = field(default_factory=list)
    previews: OrderedDict[str, PendingPreview] = field(default_factory=OrderedDict)
    version: int = 1
    user_name: str = "Coordinator"
    user_email: str | None = None


class SessionStore:
    """In-memory, size-capped per-session state store (single-worker deployment)."""

    def __init__(self, max_sessions: int = MAX_SESSIONS) -> None:
        self.max_sessions = max_sessions
        self._sessions: OrderedDict[str, SessionState] = OrderedDict()

    def create_session(
        self, session_id: str, user_name: str = "Coordinator", user_email: str | None = None
    ) -> SessionState:
        state = self.get_or_create(session_id)
        state.user_name = user_name
        state.user_email = user_email
        return state

    def exists(self, session_id: str) -> bool:
        return session_id in self._sessions

    def get_or_create(self, session_id: str) -> SessionState:
        state = self._sessions.get(session_id)
        if state is not None:
            self._sessions.move_to_end(session_id)
            return state
        while len(self._sessions) >= self.max_sessions:
            self._sessions.popitem(last=False)
        state = SessionState()
        self._sessions[session_id] = state
        return state

    def create_preview(
        self,
        session_id: str,
        message: str,
        parsed: ParsedMessage,
        solution: SolutionResult,
    ) -> PendingPreview:
        state = self.get_or_create(session_id)
        preview_id = secrets.token_urlsafe(16)
        preview = PendingPreview(
            preview_id=preview_id,
            base_version=state.version,
            message=message,
            parsed=parsed,
            solution=solution,
        )
        state.previews[preview_id] = preview
        while len(state.previews) > MAX_PREVIEWS_PER_SESSION:
            state.previews.popitem(last=False)
        return preview

    def apply_preview(self, session_id: str, preview_id: str) -> tuple[bool, str, SessionState]:
        state = self.get_or_create(session_id)
        preview = state.previews.get(preview_id)
        if preview is None:
            return False, "Preview not found or already applied. Please submit the message again.", state
        if preview.base_version != state.version:
            state.previews.pop(preview_id, None)
            return False, "This preview is stale because the timetable has changed. Please preview again.", state
        if not preview.solution.valid:
            state.previews.pop(preview_id, None)
            return False, "Change rejected: independent clash validation failed.", state

        # Save undo snapshot
        state.undo_stack.append(
            Snapshot(
                timetable=deepcopy(state.timetable),
                unavailability=deepcopy(state.unavailability),
                history=deepcopy(state.history),
            )
        )
        if len(state.undo_stack) > MAX_UNDO_STACK:
            state.undo_stack.pop(0)

        # Commit
        state.timetable = deepcopy(preview.solution.timetable)
        state.unavailability = deepcopy(preview.solution.unavailability)

        summary_parts = []
        for ev in preview.parsed.events:
            slot_txt = ev.from_slot if ev.from_slot == ev.to_slot else f"{ev.from_slot} to {ev.to_slot}"
            summary_parts.append(f"{ev.name} unavailable ({slot_txt})")
        history_item = HistoryItem(
            id=secrets.token_hex(6),
            timestamp=datetime.now(timezone.utc).isoformat(),
            message=preview.message,
            summary="; ".join(summary_parts) or preview.message,
            events=deepcopy(preview.parsed.events),
            changes=deepcopy(preview.solution.changes),
            parser_source=preview.parsed.parser_source,
            assumed_full_day=preview.parsed.assumed_full_day,
        )
        state.history.insert(0, history_item)
        if len(state.history) > MAX_HISTORY:
            state.history = state.history[:MAX_HISTORY]

        state.version += 1
        state.previews.clear()
        return True, "Applied", state

    def undo(self, session_id: str) -> tuple[bool, SessionState]:
        state = self.get_or_create(session_id)
        if not state.undo_stack:
            return False, state
        snap = state.undo_stack.pop()
        state.timetable = snap.timetable
        state.unavailability = snap.unavailability
        state.history = snap.history
        state.version += 1
        state.previews.clear()
        return True, state

    def reset(self, session_id: str) -> SessionState:
        state = self.get_or_create(session_id)
        state.timetable = get_seed_timetable()
        state.unavailability = UnavailabilityState()
        state.history = []
        state.undo_stack = []
        state.previews.clear()
        state.version += 1
        return state

    def delete_session(self, session_id: str) -> None:
        self._sessions.pop(session_id, None)
