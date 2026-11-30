import hashlib
import hmac
import os
import secrets
import sqlite3

from fastapi import Header, HTTPException

import os

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
os.makedirs(_DATA, exist_ok=True)
DB_PATH = os.environ.get("MAKIMONO_DB", os.path.join(_DATA, "makimono.db"))



def db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def hash_pw(pw: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), 120000).hex()
    return f"{salt}${dk}"


def check_pw(pw: str, stored: str) -> bool:
    salt, dk = stored.split("$")
    return hmac.compare_digest(
        dk, hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), 120000).hex()
    )


def user_from_token(authorization: str = Header(None)) -> int:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "missing token")
    con = db()
    row = con.execute("SELECT user_id FROM tokens WHERE token=?", (authorization[7:],)).fetchone()
    con.close()
    if not row:
        raise HTTPException(401, "bad token")
    return row["user_id"]