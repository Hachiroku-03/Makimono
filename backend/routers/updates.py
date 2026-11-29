from fastapi import APIRouter

from core import db

router = APIRouter(prefix="/updates", tags=["updates"])


@router.get("")
def updates(since: int = 0):
    con = db()
    rows = [dict(r) for r in con.execute(
        "SELECT c.id AS chapter_id, c.title, c.number, c.published_at, "
        "m.id AS manga_id, m.title AS manga_title, m.cover_url "
        "FROM cat_chapter c JOIN cat_manga m ON m.id = c.manga_id "
        "WHERE c.published_at > ? ORDER BY c.published_at DESC LIMIT 100",
        (since,))]
    con.close()
    return rows