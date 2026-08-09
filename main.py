from datetime import datetime, timezone
from pathlib import Path
import secrets
import sqlite3

from flask import Flask, jsonify, request


app = Flask(__name__)
DB_PATH = Path(__file__).with_name("texts.sqlite3")


def connect():
    return sqlite3.connect(DB_PATH)


with connect() as db:
    db.execute(
        "CREATE TABLE IF NOT EXISTS texts ("
        "id TEXT PRIMARY KEY, text TEXT NOT NULL, uploadTime TEXT NOT NULL)"
    )


@app.post("/api/upload-text")
def upload_text():
    data = request.get_json(silent=True) or {}
    text = data.get("text")
    if not isinstance(text, str):
        return jsonify(error="text must be a string"), 400

    upload_time = datetime.now(timezone.utc).isoformat()
    while True:
        text_id = secrets.token_urlsafe(9)
        try:
            with connect() as db:
                db.execute(
                    "INSERT INTO texts (id, text, uploadTime) VALUES (?, ?, ?)",
                    (text_id, text, upload_time),
                )
            break
        except sqlite3.IntegrityError:
            continue
    return jsonify(id=text_id)


@app.get("/api/fetch-text")
def fetch_text():
    text_id = request.args.get("id", "")
    with connect() as db:
        row = db.execute(
            "SELECT text, uploadTime FROM texts WHERE id = ?", (text_id,)
        ).fetchone()
    if row is None:
        return jsonify(error="text not found"), 404
    return jsonify(id=text_id, text=row[0], uploadTime=row[1])


if __name__ == "__main__":
    app.run()
