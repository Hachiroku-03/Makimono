import time
import secrets
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel
from urllib.parse import urlparse

from core import db, hash_pw, check_pw
from routers.sync import router as sync_router
from routers.stats import router as stats_router
from routers.updates import router as updates_router
from routers.backup import router as backup_router


def init():
    con = db()
    con.executescript(
        """
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE, pass_hash TEXT, created_at INTEGER);
        CREATE TABLE IF NOT EXISTS tokens(token TEXT PRIMARY KEY, user_id INTEGER, created_at INTEGER);
        CREATE TABLE IF NOT EXISTS library(
            user_id INTEGER, manga_id TEXT, category TEXT, added_at INTEGER, updated_at INTEGER,
            deleted INTEGER DEFAULT 0, PRIMARY KEY(user_id, manga_id)
        );
        CREATE TABLE IF NOT EXISTS progress(
            user_id INTEGER, chapter_id TEXT, page_index INTEGER, completed INTEGER, updated_at INTEGER,
            PRIMARY KEY(user_id, chapter_id)
        );
        CREATE TABLE IF NOT EXISTS bookmarks(
            user_id INTEGER, id TEXT, chapter_id TEXT, page_index INTEGER, created_at INTEGER,
            PRIMARY KEY(user_id, id)
        );
        CREATE TABLE IF NOT EXISTS settings(
            user_id INTEGER, key TEXT, value TEXT, updated_at INTEGER, PRIMARY KEY(user_id, key)
        );
        CREATE TABLE IF NOT EXISTS cat_manga(
            id TEXT PRIMARY KEY, title TEXT, author TEXT, genre TEXT, status TEXT,
            description TEXT, cover_url TEXT
        );
        CREATE TABLE IF NOT EXISTS cat_chapter(
            id TEXT PRIMARY KEY, manga_id TEXT, title TEXT, number REAL,
            page_count INTEGER, published_at INTEGER
        );
        CREATE TABLE IF NOT EXISTS cat_page(
            id TEXT PRIMARY KEY, chapter_id TEXT, idx INTEGER, url TEXT, width INTEGER, height INTEGER
        );
        """
    )
    try:
        con.execute("ALTER TABLE library ADD COLUMN deleted INTEGER DEFAULT 0")
    except Exception:
        pass
    # No seeding: the catalog is empty until you push real content of your own.
    con.commit()
    con.close()


# ---- shared, pooled HTTP client (connection reuse = fast image loads) ----
MD_UA = "Makimono/1.0 (offline-first manga reader)"
MD_HOSTS = ("mangadex.org", "mangadex.network", "mangadex.cloud")
_client: httpx.AsyncClient | None = None


def client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(30.0, connect=10.0),
            follow_redirects=True,
            limits=httpx.Limits(max_connections=64, max_keepalive_connections=32),
            headers={"User-Agent": MD_UA},
        )
    return _client


@asynccontextmanager
async def lifespan(app):
    init()
    yield
    if _client and not _client.is_closed:
        await _client.aclose()


app = FastAPI(title="Makimono Sync + Catalog", version="0.5.0", lifespan=lifespan)
app.include_router(sync_router)
app.include_router(stats_router)
app.include_router(updates_router)
app.include_router(backup_router)


class Creds(BaseModel):
    email: str
    password: str


@app.get("/health")
def health():
    return {"ok": True, "service": "makimono-sync", "version": "0.5.0"}

@app.api_route("/", methods=["GET", "HEAD"])
def root():
    return {"ok": True, "service": "makimono-proxy", "docs": "/health",
            "proxy": "/mangadex/{path}", "images": "/img?url=..."}

@app.post("/auth/register")
def register(c: Creds):
    con = db()
    try:
        cur = con.execute(
            "INSERT INTO users(email, pass_hash, created_at) VALUES(?,?,?)",
            (c.email.lower(), hash_pw(c.password), int(time.time())),
        )
        uid = cur.lastrowid
    except Exception:
        con.close()
        raise HTTPException(409, "email already registered")
    tok = secrets.token_urlsafe(32)
    con.execute("INSERT INTO tokens VALUES(?,?,?)", (tok, uid, int(time.time())))
    con.commit()
    con.close()
    return {"token": tok, "userId": uid}


@app.post("/auth/login")
def login(c: Creds):
    con = db()
    row = con.execute("SELECT * FROM users WHERE email=?", (c.email.lower(),)).fetchone()
    if not row or not check_pw(c.password, row["pass_hash"]):
        con.close()
        raise HTTPException(401, "bad credentials")
    tok = secrets.token_urlsafe(32)
    con.execute("INSERT INTO tokens VALUES(?,?,?)", (tok, row["id"], int(time.time())))
    con.commit()
    con.close()
    return {"token": tok, "userId": row["id"]}


@app.get("/catalog/manga")
def catalog(q: str = ""):
    con = db()
    if q.strip():
        rows = [dict(r) for r in con.execute(
            "SELECT * FROM cat_manga WHERE title LIKE ? OR author LIKE ? OR genre LIKE ? ORDER BY title",
            (f"%{q}%", f"%{q}%", f"%{q}%"))]
    else:
        rows = [dict(r) for r in con.execute("SELECT * FROM cat_manga ORDER BY title")]
    con.close()
    return rows


@app.get("/catalog/manga/{mid}/chapters")
def catalog_chapters(mid: str):
    con = db()
    m = con.execute("SELECT * FROM cat_manga WHERE id=?", (mid,)).fetchone()
    if not m:
        con.close()
        raise HTTPException(404, "manga not found")
    chapters = []
    for c in con.execute("SELECT * FROM cat_chapter WHERE manga_id=? ORDER BY number", (mid,)):
        ch = dict(c)
        ch["pages"] = [dict(p) for p in con.execute(
            "SELECT * FROM cat_page WHERE chapter_id=? ORDER BY idx", (ch["id"],))]
        chapters.append(ch)
    con.close()
    return chapters


@app.api_route("/mangadex/{path:path}", methods=["GET"])
async def mangadex_proxy(path: str, request: Request):
    url = f"https://api.mangadex.org/{path}"
    if str(request.url.query):
        url += f"?{request.url.query}"
    try:
        r = await client().get(url, headers={"Accept": "application/json"})
    except httpx.HTTPError as e:
        raise HTTPException(502, f"mangadex upstream error: {e}")
    if r.status_code == 429:
        raise HTTPException(429, "rate limited")
    try:
        body = r.json()
    except ValueError:
        raise HTTPException(502, "non-json from mangadex")
    return JSONResponse(body, status_code=r.status_code)


@app.get("/img")
async def img_proxy(url: str = Query(...)):
    host = urlparse(url).hostname or ""
    if not any(host == h or host.endswith("." + h) for h in MD_HOSTS):
        raise HTTPException(403, "host not allowed")
    try:
        r = await client().get(url)
        if r.status_code >= 500:  # rotating CDNs flake — retry once
            r = await client().get(url)
    except httpx.HTTPError as e:
        raise HTTPException(502, f"image upstream error: {e}")
    if r.status_code != 200:
        raise HTTPException(r.status_code, "image fetch failed")
    return Response(
        content=r.content,
        media_type=r.headers.get("content-type", "image/jpeg"),
        headers={"Cache-Control": "public, max-age=86400"},
    )