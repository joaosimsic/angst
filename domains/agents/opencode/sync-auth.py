import json
import os
import sqlite3
import time
from pathlib import Path

key = os.environ["OPENCODE_GO_API_KEY"]
auth_file = Path(os.environ["OPENCODE_AUTH_FILE"])
entry = {"type": "api", "key": key}

# Legacy auth.json (pre-v2 / plugins)
try:
    data = json.loads(auth_file.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        data = {}
except (FileNotFoundError, json.JSONDecodeError, OSError):
    data = {}
data["opencode-go"] = entry
if "opencode" in data:
    data["opencode"] = entry
auth_file.parent.mkdir(parents=True, exist_ok=True)
tmp = auth_file.with_suffix(auth_file.suffix + ".tmp")
tmp.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
os.replace(tmp, auth_file)
os.chmod(auth_file, 0o600)

# OpenCode 2.x stores active API keys in SQLite `credential` (auth export/import).
data_home = Path(os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local/share"))
db_path = data_home / "opencode" / "opencode.db"
if not db_path.is_file():
    raise SystemExit(0)

cred_value = json.dumps({"type": "key", "key": key}, separators=(",", ":"))
now_ms = int(time.time() * 1000)
con = sqlite3.connect(db_path)
try:
    cur = con.cursor()
    cur.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='credential'"
    )
    if cur.fetchone() is None:
        raise SystemExit(0)
    for integration_id in ("opencode-go", "opencode"):
        cur.execute(
            "UPDATE credential SET value = ?, time_updated = ? WHERE integration_id = ?",
            (cred_value, now_ms, integration_id),
        )
        if cur.rowcount == 0:
            cur.execute(
                "INSERT INTO credential (id, integration_id, label, value, time_created, time_updated) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (
                    f"cred_angst_{integration_id.replace('-', '_')}",
                    integration_id,
                    "API key",
                    cred_value,
                    now_ms,
                    now_ms,
                ),
            )
    con.commit()
finally:
    con.close()
