from __future__ import annotations

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(monkeypatch, tmp_path):
    monkeypatch.setenv("ACCESS_CODE", "test-coord-code")
    monkeypatch.setenv("SECRET_KEY", "test-secret-key-at-least-32-chars-long")
    monkeypatch.setenv("COOKIE_SECURE", "false")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("SQLITE_PATH", str(tmp_path / "test_users.db"))

    from app.main import create_app

    app = create_app()
    return TestClient(app, base_url="http://localhost")


def _login(client: TestClient, code: str = "test-coord-code"):
    return client.post("/api/login", json={"access_code": code})


def test_refuses_to_start_without_secrets(monkeypatch):
    # Use empty strings so load_dotenv(override=False) in app.main does not re-populate from local .env
    monkeypatch.setenv("ACCESS_CODE", "")
    monkeypatch.setenv("SECRET_KEY", "")
    with pytest.raises(RuntimeError):
        from app.main import create_app

        create_app()


def test_gemini_fallback_on_error_and_unknown_name(monkeypatch):
    import asyncio
    import app.parser as parser_mod

    monkeypatch.setenv("GEMINI_API_KEY", "fake-key-for-test")

    def boom(msg, model, key):
        raise RuntimeError("quota exceeded")

    monkeypatch.setattr(parser_mod, "_call_gemini_sync", boom)
    res = asyncio.run(parser_mod.parse_message("Patil sir is on leave after 11"))
    assert res.parser_source == "offline"
    assert res.intent == "disruption"
    assert res.events[0].name == "Patil"
    assert res.events[0].from_slot == "11-12"
    assert res.events[0].to_slot == "12-1"

    def unknown_teacher(msg, model, key):
        return '{"intent":"disruption","events":[{"type":"teacher","name":"Phantom","from_slot":"10-11","to_slot":"12-1"}],"question":null}'

    monkeypatch.setattr(parser_mod, "_call_gemini_sync", unknown_teacher)
    res2 = asyncio.run(parser_mod.parse_message("Phantom sir is absent"))
    assert res2.intent == "unclear"
    assert res2.events == []
    assert "Patil" in res2.options


def test_health_and_security_headers(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}
    assert "Content-Security-Policy" in res.headers
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"
    assert res.headers["Referrer-Policy"] == "no-referrer"
    # Docs disabled
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404
    # No CORS headers
    assert "access-control-allow-origin" not in {k.lower() for k in res.headers}


def test_auth_required_and_cookie_flags(client: TestClient):
    assert client.get("/api/state").status_code == 401
    assert _login(client, "wrong-code").status_code == 401
    res = _login(client)
    assert res.status_code == 200
    set_cookie = res.headers.get("set-cookie", "").lower()
    assert "httponly" in set_cookie
    assert "samesite=strict" in set_cookie
    assert "secure" not in set_cookie.split(";")
    assert client.get("/api/state").status_code == 200

    # Logout ends the server-side session even if the old cookie were replayed
    old_cookie = res.cookies.get("classrescue_session")
    out = client.post("/api/logout")
    assert out.status_code == 200
    assert out.json() == {"authenticated": False}
    assert client.get("/api/state").status_code == 401
    client.cookies.set("classrescue_session", old_cookie)
    assert client.get("/api/state").status_code == 401


def test_secure_cookie_enforced_outside_localhost(monkeypatch, tmp_path):
    monkeypatch.setenv("ACCESS_CODE", "test-coord-code")
    monkeypatch.setenv("SECRET_KEY", "test-secret-key-at-least-32-chars-long")
    monkeypatch.setenv("COOKIE_SECURE", "false")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("SQLITE_PATH", str(tmp_path / "prod_users.db"))
    from app.main import create_app

    prod_client = TestClient(create_app(), base_url="https://classrescue.example.com")
    res = prod_client.post("/api/login", json={"access_code": "test-coord-code"})
    assert res.status_code == 200
    flags = [part.strip().lower() for part in res.headers.get("set-cookie", "").split(";")]
    assert "secure" in flags
    assert "httponly" in flags
    assert "samesite=strict" in flags


def test_all_data_endpoints_blocked_unauthenticated(client: TestClient):
    assert client.get("/api/state").status_code == 401
    assert client.post("/api/message", json={"message": "Patil sir is absent"}).status_code == 401
    assert client.post("/api/apply", json={"preview_id": "fake"}).status_code == 401
    assert client.post("/api/undo").status_code == 401
    assert client.post("/api/reset").status_code == 401


def test_signup_argon2_duplicate_wrong_password_and_logout(client: TestClient):
    from app.db import UserDatabase

    # Wrong invite code blocked
    bad_inv = client.post(
        "/api/signup",
        json={
            "name": "Alice",
            "email": "alice@college.edu",
            "password": "password123",
            "confirm_password": "password123",
            "invite_code": "wrong-invite",
        },
    )
    assert bad_inv.status_code == 403

    # Mismatched password blocked
    bad_match = client.post(
        "/api/signup",
        json={
            "name": "Alice",
            "email": "alice@college.edu",
            "password": "password123",
            "confirm_password": "password999",
            "invite_code": "test-coord-code",
        },
    )
    assert bad_match.status_code == 400

    # Short password rejected by Pydantic
    bad_len = client.post(
        "/api/signup",
        json={
            "name": "Alice",
            "email": "alice@college.edu",
            "password": "short",
            "confirm_password": "short",
            "invite_code": "test-coord-code",
        },
    )
    assert bad_len.status_code == 422

    # Valid signup
    ok = client.post(
        "/api/signup",
        json={
            "name": "Alice Coord",
            "email": "Alice@College.edu",
            "password": "strongpassword123",
            "confirm_password": "strongpassword123",
            "invite_code": "test-coord-code",
        },
    )
    assert ok.status_code == 200
    assert ok.json()["authenticated"] is True
    state = client.get("/api/state")
    assert state.status_code == 200
    assert state.json()["signed_in_user"] == "Alice Coord"

    # Password stored as Argon2 hash (never plaintext)
    db = UserDatabase()
    stored_hash = db.get_password_hash_for_email("alice@college.edu")
    assert stored_hash is not None
    assert stored_hash.startswith("$argon2")
    assert "strongpassword123" not in stored_hash

    # Duplicate email (case-insensitive) rejected
    dup = client.post(
        "/api/signup",
        json={
            "name": "Alice Two",
            "email": "alice@college.edu",
            "password": "anotherpassword123",
            "confirm_password": "anotherpassword123",
            "invite_code": "test-coord-code",
        },
    )
    assert dup.status_code == 409

    # Logout ends session
    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/state").status_code == 401

    # Wrong password rejected
    wrong_pw = client.post(
        "/api/login",
        json={"email": "alice@college.edu", "password": "wrongpassword"},
    )
    assert wrong_pw.status_code == 401

    # Valid email/password login succeeds
    good_login = client.post(
        "/api/login",
        json={"email": "alice@college.edu", "password": "strongpassword123"},
    )
    assert good_login.status_code == 200
    assert client.get("/api/state").json()["signed_in_user"] == "Alice Coord"


def test_signup_rate_limiting(client: TestClient):
    codes = []
    for i in range(11):
        codes.append(
            client.post(
                "/api/signup",
                json={
                    "name": "User",
                    "email": f"u{i}@college.edu",
                    "password": "password123",
                    "confirm_password": "password123",
                    "invite_code": "wrong",
                },
            ).status_code
        )
    assert codes[-1] == 429


def test_rejects_unknown_fields_and_long_messages(client: TestClient):
    _login(client)
    # Unknown field on login
    assert client.post("/api/login", json={"access_code": "x", "extra": 1}).status_code == 422
    # Unknown field on message
    assert client.post("/api/message", json={"message": "hi", "foo": "bar"}).status_code == 422
    # Too long message (>300)
    assert client.post("/api/message", json={"message": "a" * 301}).status_code == 422
    # Unknown field on apply
    assert client.post("/api/apply", json={"preview_id": "abc", "timetable": []}).status_code == 422


def test_four_messages_preview_apply_stale_undo_reset(client: TestClient):
    _login(client)

    # Preview 1 does NOT mutate state
    p1 = client.post("/api/message", json={"message": "Patil sir is on leave after 11"})
    assert p1.status_code == 200
    d1 = p1.json()
    assert d1["parsed"]["intent"] == "disruption"
    assert d1["parsed"]["parser_source"] == "offline"
    assert d1["preview_id"] is not None
    state_before = client.get("/api/state").json()
    syb_dsa_before = next(e for e in state_before["timetable"] if e["id"] == "SY-B-DSA")
    assert syb_dsa_before["teacher"] == "Patil"

    # Create a second preview (also at version 1) to test stale rejection
    p_stale = client.post("/api/message", json={"message": "Lab 2 PCs are down today"}).json()

    # Apply preview 1
    a1 = client.post("/api/apply", json={"preview_id": d1["preview_id"]})
    assert a1.status_code == 200
    syb_dsa_after = next(e for e in a1.json()["timetable"] if e["id"] == "SY-B-DSA")
    assert syb_dsa_after["teacher"] == "Deshmukh"

    # Re-applying preview 1 fails
    assert client.post("/api/apply", json={"preview_id": d1["preview_id"]}).status_code == 409
    # Applying stale preview fails
    assert client.post("/api/apply", json={"preview_id": p_stale["preview_id"]}).status_code == 409

    # 2. Lab 2 PCs are down today
    p2 = client.post("/api/message", json={"message": "Lab 2 PCs are down today"}).json()
    a2 = client.post("/api/apply", json={"preview_id": p2["preview_id"]}).json()
    lab = next(e for e in a2["timetable"] if e["id"] == "SY-A-DBMS-LAB")
    assert lab["slot"] == "12-1" and lab["room"] == "Lab 1" and lab["teacher"] == "Kulkarni"

    # 3. Deshmukh sir is also absent (no time -> assumed_full_day)
    p3 = client.post("/api/message", json={"message": "Deshmukh sir is also absent"}).json()
    assert p3["parsed"]["assumed_full_day"] is True
    assert "SY-B-DSA" in p3["solution"]["broken_earlier_fixes"]
    a3 = client.post("/api/apply", json={"preview_id": p3["preview_id"]}).json()
    syb_dsa3 = next(e for e in a3["timetable"] if e["id"] == "SY-B-DSA")
    assert syb_dsa3["teacher"] == "Joshi"

    # 4. Joshi sir won't be coming
    p4 = client.post("/api/message", json={"message": "Joshi sir won't be coming"}).json()
    assert p4["parsed"]["assumed_full_day"] is True
    a4 = client.post("/api/apply", json={"preview_id": p4["preview_id"]}).json()
    by_id = {e["id"]: e for e in a4["timetable"]}
    assert by_id["SY-B-DSA"]["status"] == "unresolved"
    assert by_id["SY-B-MATHS"]["status"] == "unresolved"
    assert "to be confirmed by coordinator" in a4["last_notice_text"]
    assert len(a4["history"]) == 4

    # Undo restores step 3
    u = client.post("/api/undo").json()
    assert len(u["history"]) == 3
    by_id_u = {e["id"]: e for e in u["timetable"]}
    assert by_id_u["SY-B-DSA"]["teacher"] == "Joshi"
    assert by_id_u["SY-B-DSA"]["status"] == "changed"

    # Reset restores seed
    r = client.post("/api/reset").json()
    assert len(r["history"]) == 0
    assert r["can_undo"] is False
    by_id_r = {e["id"]: e for e in r["timetable"]}
    assert by_id_r["SY-B-DSA"]["teacher"] == "Patil"
    assert by_id_r["SY-A-DBMS-LAB"]["room"] == "Lab 2"


def test_ambiguous_and_unrelated_messages(client: TestClient):
    _login(client)
    p1 = client.post("/api/message", json={"message": "sir is absent"}).json()
    assert p1["parsed"]["intent"] == "unclear"
    assert p1["preview_id"] is None
    assert "Patil" in p1["parsed"]["options"]

    p2 = client.post("/api/message", json={"message": "lab is not working"}).json()
    assert p2["parsed"]["intent"] == "unclear"
    assert p2["parsed"]["options"] == ["Lab 1", "Lab 2"]

    p3 = client.post("/api/message", json={"message": "what is the weather today"}).json()
    assert p3["parsed"]["intent"] == "unrelated"
    assert p3["preview_id"] is None


def test_login_rate_limiting(client: TestClient):
    codes = []
    for _ in range(11):
        codes.append(_login(client, "bad").status_code)
    assert codes[-1] == 429
