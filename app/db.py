from __future__ import annotations

import os
import re
import sqlite3
import threading
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_hasher = PasswordHasher()


class DuplicateEmailError(Exception):
    """Raised when attempting to register an email address that already exists."""


class InvalidCredentialsError(Exception):
    """Raised when email or password verification fails."""


@dataclass(frozen=True)
class UserRecord:
    id: str
    name: str
    email: str
    created_at: str


def normalize_email(email: str) -> str:
    return email.strip().lower()


def is_valid_email(email: str) -> bool:
    return bool(_EMAIL_RE.match(normalize_email(email)))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False


class UserDatabase:
    """User account store using Postgres (DATABASE_URL) in production or SQLite locally."""

    def __init__(self, database_url: str | None = None, sqlite_path: str | None = None) -> None:
        raw_url = (database_url if database_url is not None else os.getenv("DATABASE_URL", "")).strip()
        if raw_url.startswith("postgres://"):
            raw_url = "postgresql://" + raw_url[len("postgres://") :]
        self.database_url = raw_url
        self.use_postgres = raw_url.startswith("postgresql://")
        self.sqlite_path = (
            sqlite_path
            if sqlite_path is not None
            else os.getenv("SQLITE_PATH", "classrescue.db").strip() or "classrescue.db"
        )
        self._lock = threading.Lock()
        self.init_db()

    def _connect_sqlite(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.sqlite_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        return conn

    def _connect_postgres(self):
        import psycopg

        return psycopg.connect(self.database_url)

    def init_db(self) -> None:
        if self.use_postgres:
            with self._connect_postgres() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        CREATE TABLE IF NOT EXISTS users (
                            id TEXT PRIMARY KEY,
                            name TEXT NOT NULL,
                            email TEXT UNIQUE NOT NULL,
                            password_hash TEXT NOT NULL,
                            created_at TEXT NOT NULL
                        )
                        """
                    )
                conn.commit()
        else:
            with self._lock:
                with self._connect_sqlite() as conn:
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS users (
                            id TEXT PRIMARY KEY,
                            name TEXT NOT NULL,
                            email TEXT UNIQUE NOT NULL,
                            password_hash TEXT NOT NULL,
                            created_at TEXT NOT NULL
                        )
                        """
                    )
                    conn.commit()

    def create_user(self, name: str, email: str, password: str) -> UserRecord:
        clean_name = name.strip()
        clean_email = normalize_email(email)
        if not clean_name:
            raise ValueError("Name is required.")
        if not is_valid_email(clean_email):
            raise ValueError("Please enter a valid email address.")
        if len(password) < 8:
            raise ValueError("Password must be at least 8 characters.")

        user_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        pw_hash = hash_password(password)

        if self.use_postgres:
            import psycopg

            try:
                with self._connect_postgres() as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            INSERT INTO users (id, name, email, password_hash, created_at)
                            VALUES (%s, %s, %s, %s, %s)
                            """,
                            (user_id, clean_name, clean_email, pw_hash, created_at),
                        )
                    conn.commit()
            except psycopg.errors.UniqueViolation as exc:
                raise DuplicateEmailError("An account with this email already exists.") from exc
        else:
            with self._lock:
                try:
                    with self._connect_sqlite() as conn:
                        conn.execute(
                            """
                            INSERT INTO users (id, name, email, password_hash, created_at)
                            VALUES (?, ?, ?, ?, ?)
                            """,
                            (user_id, clean_name, clean_email, pw_hash, created_at),
                        )
                        conn.commit()
                except sqlite3.IntegrityError as exc:
                    raise DuplicateEmailError("An account with this email already exists.") from exc

        return UserRecord(id=user_id, name=clean_name, email=clean_email, created_at=created_at)

    def authenticate_user(self, email: str, password: str) -> UserRecord:
        clean_email = normalize_email(email)
        row: Optional[tuple] = None

        if self.use_postgres:
            with self._connect_postgres() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT id, name, email, password_hash, created_at FROM users WHERE email = %s",
                        (clean_email,),
                    )
                    row = cur.fetchone()
        else:
            with self._lock:
                with self._connect_sqlite() as conn:
                    r = conn.execute(
                        "SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?",
                        (clean_email,),
                    ).fetchone()
                    if r is not None:
                        row = (r["id"], r["name"], r["email"], r["password_hash"], r["created_at"])

        if row is None:
            # Constant-ish dummy check to avoid fast user enumeration timing
            verify_password(_DUMMY_HASH, password)
            raise InvalidCredentialsError("Invalid email or password.")

        user_id, name, db_email, pw_hash, created_at = row
        if not verify_password(pw_hash, password):
            raise InvalidCredentialsError("Invalid email or password.")

        return UserRecord(id=user_id, name=name, email=db_email, created_at=created_at)

    def get_password_hash_for_email(self, email: str) -> Optional[str]:
        """Helper used only by tests to confirm hashes are stored with Argon2."""
        clean_email = normalize_email(email)
        if self.use_postgres:
            with self._connect_postgres() as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT password_hash FROM users WHERE email = %s", (clean_email,))
                    row = cur.fetchone()
                    return row[0] if row else None
        with self._lock:
            with self._connect_sqlite() as conn:
                r = conn.execute(
                    "SELECT password_hash FROM users WHERE email = ?", (clean_email,)
                ).fetchone()
                return r["password_hash"] if r else None


_DUMMY_HASH = hash_password("not-a-real-user-password-timing-guard")
