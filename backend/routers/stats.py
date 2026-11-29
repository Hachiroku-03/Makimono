import time
from collections import defaultdict

from fastapi import APIRouter, Depends

from core import db, user_from_token

router = APIRouter(prefix="/stats", tags=["stats"])


@router.get("")
def stats(uid: int = Depends(user_from_token)):
    con = db()
    rows = [dict(r) for r in con.execute(
        "SELECT chapter_id, page_index, completed, updated_at FROM progress WHERE user_id=?", (uid,))]
    con.close()

    chapters_read = sum(1 for r in rows if r["completed"])
    pages_read = sum(r["page_index"] + 1 for r in rows)
    days = defaultdict(int)
    for r in rows:
        day = time.strftime("%Y-%m-%d", time.localtime(r["updated_at"] / 1000))
        days[day] += 1

    today = time.strftime("%Y-%m-%d")
    yesterday = time.strftime("%Y-%m-%d", time.localtime(time.time() - 86400))
    streak = 0
    cursor = today if today in days else yesterday
    while cursor in days:
        streak += 1
        cursor = time.strftime("%Y-%m-%d", time.localtime(time.mktime(time.strptime(cursor, "%Y-%m-%d")) - 86400))

    last7 = []
    for i in range(6, -1, -1):
        d = time.strftime("%Y-%m-%d", time.localtime(time.time() - i * 86400))
        last7.append({"day": d, "count": days.get(d, 0)})

    return {
        "chaptersRead": chapters_read,
        "pagesRead": pages_read,
        "activeDays": len(days),
        "streak": streak,
        "last7": last7,
    }