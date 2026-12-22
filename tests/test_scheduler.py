from __future__ import annotations

from app.models import (
    DisruptionEvent,
    UnavailabilityState,
    get_seed_timetable,
)
from app.scheduler import solve_disruption, validate


def _by_id(timetable):
    return {e.id: e for e in timetable}


def test_seed_timetable_is_valid():
    tt = get_seed_timetable()
    errors = validate(tt, UnavailabilityState())
    assert errors == []


def test_four_disruptions_in_sequence():
    # Step 0: Seed
    tt = get_seed_timetable()
    unavail = UnavailabilityState()

    # 1. "Patil sir is on leave after 11"
    res1 = solve_disruption(
        tt,
        unavail,
        [DisruptionEvent(type="teacher", name="Patil", from_slot="11-12", to_slot="12-1")],
    )
    assert res1.valid, res1.validation_errors
    m1 = _by_id(res1.timetable)
    assert m1["SY-A-DSA"].slot == "10-11"
    assert m1["SY-A-DSA"].teacher == "Patil"
    assert m1["SY-A-DSA"].status == "unchanged"
    assert m1["SY-B-DSA"].slot == "11-12"
    assert m1["SY-B-DSA"].teacher == "Deshmukh"
    assert m1["SY-B-DSA"].room == "302"
    assert m1["SY-B-DSA"].status == "changed"
    assert "Deshmukh" in (m1["SY-B-DSA"].reason or "")
    assert "lightest load" in (m1["SY-B-DSA"].reason or "")

    # 2. "Lab 2 PCs are down today"
    res2 = solve_disruption(
        res1.timetable,
        res1.unavailability,
        [DisruptionEvent(type="room", name="Lab 2", from_slot="10-11", to_slot="12-1")],
    )
    assert res2.valid, res2.validation_errors
    m2 = _by_id(res2.timetable)
    assert m2["SY-A-DBMS-LAB"].slot == "12-1"
    assert m2["SY-A-DBMS-LAB"].room == "Lab 1"
    assert m2["SY-A-DBMS-LAB"].teacher == "Kulkarni"
    assert m2["SY-A-DBMS-LAB"].status == "moved"
    # Fix 1 stays
    assert m2["SY-B-DSA"].slot == "11-12"
    assert m2["SY-B-DSA"].teacher == "Deshmukh"
    assert m2["SY-B-DSA"].room == "302"
    assert res2.broken_earlier_fixes == []

    # 3. "Deshmukh sir is also absent"
    res3 = solve_disruption(
        res2.timetable,
        res2.unavailability,
        [DisruptionEvent(type="teacher", name="Deshmukh", from_slot="10-11", to_slot="12-1")],
    )
    assert res3.valid, res3.validation_errors
    m3 = _by_id(res3.timetable)
    assert "SY-B-DSA" in res3.broken_earlier_fixes
    assert m3["SY-B-DSA"].slot == "11-12"
    assert m3["SY-B-DSA"].teacher == "Joshi"
    assert m3["SY-B-DSA"].room == "302"
    assert m3["SY-B-DSA"].status == "changed"
    # Fix 2 stays
    assert m3["SY-A-DBMS-LAB"].slot == "12-1"
    assert m3["SY-A-DBMS-LAB"].room == "Lab 1"
    assert m3["SY-A-DBMS-LAB"].teacher == "Kulkarni"
    ch3 = next(c for c in res3.changes if c.entry_id == "SY-B-DSA")
    assert ch3.repaired_earlier_fix is True
    assert ch3.broken_from_teacher == "Deshmukh"

    # 4. "Joshi sir won't be coming"
    res4 = solve_disruption(
        res3.timetable,
        res3.unavailability,
        [DisruptionEvent(type="teacher", name="Joshi", from_slot="10-11", to_slot="12-1")],
    )
    assert res4.valid, res4.validation_errors
    m4 = _by_id(res4.timetable)
    assert m4["SY-B-DSA"].status == "unresolved"
    assert m4["SY-B-MATHS"].status == "unresolved"
    assert len(m4["SY-B-DSA"].rejection_reasons) > 0
    assert len(m4["SY-B-MATHS"].rejection_reasons) > 0
    assert "to be confirmed by coordinator" in res4.notice_text
    # Fix 2 and SY-A DSA remain intact
    assert m4["SY-A-DSA"].teacher == "Patil"
    assert m4["SY-A-DSA"].slot == "10-11"
    assert m4["SY-A-DBMS-LAB"].slot == "12-1"
    assert m4["SY-A-DBMS-LAB"].room == "Lab 1"
    assert m4["SY-A-DBMS-LAB"].teacher == "Kulkarni"


def test_validator_catches_conflicts():
    tt = get_seed_timetable()
    # Force teacher double booking
    tt[2].slot = "10-11"
    errors = validate(tt, UnavailabilityState())
    assert any("Teacher clash" in e for e in errors)
    assert any("Patil" in e for e in errors)

    # Force lab in classroom
    tt2 = get_seed_timetable()
    tt2[1].room = "303"
    errors2 = validate(tt2, UnavailabilityState())
    assert any("lab session" in e for e in errors2)

    # Force unavailable teacher
    tt3 = get_seed_timetable()
    unavail = UnavailabilityState(teachers={"Patil": ["10-11"]})
    errors3 = validate(tt3, unavail)
    assert any("unavailable teacher Patil" in e for e in errors3)


def test_room_clash_reassigned_to_classroom_303():
    tt = get_seed_timetable()
    unavail = UnavailabilityState()
    res = solve_disruption(
        tt,
        unavail,
        [DisruptionEvent(type="room", name="301", from_slot="10-11", to_slot="10-11")],
    )
    assert res.valid, res.validation_errors
    m = _by_id(res.timetable)
    assert m["SY-A-DSA"].slot == "10-11"
    assert m["SY-A-DSA"].room == "303"
    assert m["SY-A-DSA"].teacher == "Patil"
    assert m["SY-A-DSA"].status == "changed"
