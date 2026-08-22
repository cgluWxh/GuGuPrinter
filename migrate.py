from __future__ import annotations

import argparse
import sqlite3
from pathlib import Path

from server.db import Database
from server.grants import AccessGrantStore
from server.records import RecordStore, RecordWrite
from server.spaces import SpaceStore

_PASTE_SPACE_VAR = "VITE_GUGU_PASTE_SPACE"
_BASE_URL_VAR = "VITE_MOENGINE_BASE_URL"
DEFAULT_BASE_URL = "http://app.localhost:4532"
_ENV_PATH = Path(__file__).resolve().parent / "frontend" / ".env.local"


def _read_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            values[key.strip()] = value.strip()
    return values


def _write_env(path: Path, values: dict[str, str]) -> None:
    lines = [f"{key}={value}" for key, value in sorted(values.items())]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def run_migration(
    *,
    database: Database,
    source_path: Path,
    base_url: str,
    dry_run: bool = False,
    env_path: Path = _ENV_PATH,
) -> dict[str, object]:
    grants = AccessGrantStore()
    spaces = SpaceStore(database, grants)
    records = RecordStore(database)

    rows = _read_papers(source_path)
    if not rows:
        raise ValueError(f"No papers found in {source_path}")

    env = _read_env(env_path)
    space_id = env.get(_PASTE_SPACE_VAR, "")

    if dry_run:
        return {
            "space_id": space_id or "(would create)",
            "papers": len(rows),
            "dry_run": True,
        }

    if not space_id:
        space = spaces.create_anonymous(app_id="gugu", kind="paste")
        space_id = str(space["id"])

    writes = [
        RecordWrite(
            namespace="kv",
            collection="papers",
            key=paper_id,
            value={"text": text, "uploadTime": upload_time},
        )
        for paper_id, text, upload_time in rows
    ]
    result = records.sync(
        app_id="gugu",
        principal_user_id=None,
        space_id=space_id,
        cursor=0,
        limit=1000,
        items=writes,
        read=False,
    )

    env[_PASTE_SPACE_VAR] = space_id
    env[_BASE_URL_VAR] = base_url
    _write_env(env_path, env)

    return {
        "space_id": space_id,
        "papers": len(result.saved),
        "dry_run": False,
    }


def _read_papers(path: Path) -> list[tuple[str, str, str]]:
    if not path.is_file():
        raise ValueError(f"Source database not found: {path}")
    connection = sqlite3.connect(path)
    try:
        rows = connection.execute(
            "SELECT id, text, uploadTime FROM texts ORDER BY uploadTime ASC"
        ).fetchall()
    finally:
        connection.close()
    return [(str(row[0]), str(row[1]), str(row[2])) for row in rows]


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate GuGuPrinter papers into MoEngine")
    parser.add_argument("--data-dir", type=Path, default=Path.cwd() / "data")
    parser.add_argument(
        "--source", type=Path, default=Path(__file__).resolve().parent / "texts2.sqlite3"
    )
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL)
    parser.add_argument("--dry-run", action="store_true")
    arguments = parser.parse_args()

    from server.config import EngineConfig

    config = EngineConfig.for_data_dir(arguments.data_dir)
    database = Database(config.database_path)
    database.initialize()
    result = run_migration(
        database=database,
        source_path=arguments.source,
        base_url=arguments.base_url,
        dry_run=arguments.dry_run,
    )
    mode = "dry-run" if result["dry_run"] else "committed"
    print(f"{mode}: space_id={result['space_id']} papers={result['papers']}")


if __name__ == "__main__":
    main()
