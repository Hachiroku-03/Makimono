from fastapi import APIRouter, Depends
from pydantic import BaseModel

from core import db, user_from_token
from routers.sync import LibraryRow, ProgressRow, BookmarkRow, SettingRow

router = APIRouter(prefix="/backup", tags=["backup"])


class BackupIn(BaseModel):
    library: list[LibraryRow] = []
    progress: list[ProgressRow] = []
    bookmarks: list[BookmarkRow] = []
    settings: list[SettingRow] = []


@router.get("")
def export_backup(uid: int = Depends(user_from_token)):
    con = db()
    lib = [dict(r) for r in con.execute(
        "SELECT manga_id AS id, category, added_at, updated_at, deleted FROM library WHERE user_id=?", (uid,))]
    prog = [dict(r) for r in con.execute(
        "SELECT chapter_id, page_index, completed, updated_at FROM progress WHERE user_id=?", (uid,))]
    marks = [dict(r) for r in con.execute(
        "SELECT id, chapter_id, page_index, created_at FROM bookmarks WHERE user_id=?", (uid,))]
    sets = [dict(r) for r in con.execute(
        "SELECT key, value, updated_at FROM settings WHERE user_id=?", (uid,))]
    con.close()
    return {"library": lib, "progress": prog, "bookmarks": marks, "settings": sets}


@router.post("/restore")
def restore(b: BackupIn, uid: int = Depends(user_from_token)):
    con = db()
    con.execute("DELETE FROM library WHERE user_id=?", (uid,))
    con.execute("DELETE FROM progress WHERE user_id=?", (uid,))
    con.execute("DELETE FROM bookmarks WHERE user_id=?", (uid,))
    con.execute("DELETE FROM settings WHERE user_id=?", (uid,))
    for r in b.library:
        con.execute("INSERT INTO library(user_id, manga_id, category, added_at, updated_at, deleted) VALUES(?,?,?,?,?,?)",
                    (uid, r.id, r.category, r.added_at, r.updated_at, r.deleted))
    for r in b.progress:
        con.execute("INSERT INTO progress(user_id, chapter_id, page_index, completed, updated_at) VALUES(?,?,?,?,?)",
                    (uid, r.chapter_id, r.page_index, r.completed, r.updated_at))
    for r in b.bookmarks:
        con.execute("INSERT INTO bookmarks(user_id, id, chapter_id, page_index, created_at) VALUES(?,?,?,?,?)",
                    (uid, r.id, r.chapter_id, r.page_index, r.created_at))
    for r in b.settings:
        con.execute("INSERT INTO settings(user_id, key, value, updated_at) VALUES(?,?,?,?)",
                    (uid, r.key, r.value, r.updated_at))
    con.commit()
    con.close()
    return {"ok": True}