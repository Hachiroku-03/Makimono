import time

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from core import db, user_from_token

router = APIRouter(tags=["sync"])


class LibraryRow(BaseModel):
    id: str
    category: str
    added_at: int
    updated_at: int
    deleted: int = 0


class ProgressRow(BaseModel):
    chapter_id: str
    page_index: int
    completed: int
    updated_at: int


class BookmarkRow(BaseModel):
    id: str
    chapter_id: str
    page_index: int
    created_at: int


class SettingRow(BaseModel):
    key: str
    value: str
    updated_at: int


class SyncIn(BaseModel):
    library: list[LibraryRow] = []
    progress: list[ProgressRow] = []
    bookmarks: list[BookmarkRow] = []
    settings: list[SettingRow] = []


@router.put("/sync")
def push(b: SyncIn, uid: int = Depends(user_from_token)):
    con = db()
    for r in b.library:
        con.execute(
            "INSERT INTO library(user_id, manga_id, category, added_at, updated_at, deleted) VALUES(?,?,?,?,?,?) "
            "ON CONFLICT(user_id, manga_id) DO UPDATE SET category=excluded.category, "
            "added_at=excluded.added_at, updated_at=excluded.updated_at, deleted=excluded.deleted "
            "WHERE excluded.updated_at > library.updated_at",
            (uid, r.id, r.category, r.added_at, r.updated_at, r.deleted),
        )
    for r in b.progress:
        con.execute(
            "INSERT INTO progress(user_id, chapter_id, page_index, completed, updated_at) VALUES(?,?,?,?,?) "
            "ON CONFLICT(user_id, chapter_id) DO UPDATE SET page_index=excluded.page_index, "
            "completed=excluded.completed, updated_at=excluded.updated_at "
            "WHERE excluded.updated_at > progress.updated_at",
            (uid, r.chapter_id, r.page_index, r.completed, r.updated_at),
        )
    for r in b.bookmarks:
        con.execute(
            "INSERT OR IGNORE INTO bookmarks(user_id, id, chapter_id, page_index, created_at) VALUES(?,?,?,?,?)",
            (uid, r.id, r.chapter_id, r.page_index, r.created_at),
        )
    for r in b.settings:
        con.execute(
            "INSERT INTO settings(user_id, key, value, updated_at) VALUES(?,?,?,?) "
            "ON CONFLICT(user_id, key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at "
            "WHERE excluded.updated_at > settings.updated_at",
            (uid, r.key, r.value, r.updated_at),
        )
    con.commit()
    con.close()
    return {"ok": True, "serverTime": int(time.time() * 1000)}


@router.get("/sync")
def pull(since: int = 0, uid: int = Depends(user_from_token)):
    con = db()
    lib = [dict(r) for r in con.execute(
        "SELECT manga_id AS id, category, added_at, updated_at, deleted FROM library WHERE user_id=? AND updated_at>?",
        (uid, since))]
    prog = [dict(r) for r in con.execute(
        "SELECT chapter_id, page_index, completed, updated_at FROM progress WHERE user_id=? AND updated_at>?",
        (uid, since))]
    marks = [dict(r) for r in con.execute(
        "SELECT id, chapter_id, page_index, created_at FROM bookmarks WHERE user_id=? AND created_at>?",
        (uid, since))]
    sets = [dict(r) for r in con.execute(
        "SELECT key, value, updated_at FROM settings WHERE user_id=? AND updated_at>?",
        (uid, since))]
    con.close()
    return {"library": lib, "progress": prog, "bookmarks": marks, "settings": sets, "serverTime": int(time.time() * 1000)}