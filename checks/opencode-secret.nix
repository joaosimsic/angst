{
  pkgs,
  opencodeConfig,
}:

let
  fakeOpencode = pkgs.writeShellScriptBin "opencode" ''
    if [ -n "''${OPENCODE_GO_API_KEY:-}" ]; then
      printf 'key=%s\n' "$OPENCODE_GO_API_KEY"
    else
      printf 'key=<unset>\n'
    fi
    printf 'args=%s\n' "$*"
  '';

  fakeNotifySend = pkgs.writeShellScriptBin "notify-send" ''
    printf '%s\n' "$*" >> "$NOTIFY_LOG"
  '';

  wrapper = import ../domains/agents/opencode/wrapper.nix {
    inherit pkgs;
    opencodePackage = fakeOpencode;
    notifySend = fakeNotifySend;
  };

  expectedConfig = pkgs.writeText "opencode-config.jsonc" opencodeConfig;
in
pkgs.runCommand "check-opencode-secret"
  {
    nativeBuildInputs = [
      pkgs.coreutils
      pkgs.gnugrep
      pkgs.python3
    ];
  }
  ''
    export HOME="$TMPDIR/home"
    export NOTIFY_LOG="$TMPDIR/notify.log"
    mkdir -p "$HOME/.secrets"
    : > "$NOTIFY_LOG"

    ${wrapper}/bin/opencode alpha > "$TMPDIR/missing.out" 2> "$TMPDIR/missing.err"
    grep -qF 'opencode: warning:' "$TMPDIR/missing.err"
    grep -qF 'missing or empty' "$TMPDIR/missing.err"
    grep -qF 'key=<unset>' "$TMPDIR/missing.out"
    grep -qF 'args=alpha' "$TMPDIR/missing.out"
    grep -qF 'OpenCode: missing secret' "$NOTIFY_LOG"
    test ! -e "$HOME/.local/share/opencode/auth.json"

    : > "$NOTIFY_LOG"
    mkdir -p "$HOME/.local/share/opencode"
    python3 - <<'PY'
    import json, os, sqlite3
    from pathlib import Path

    path = Path.home() / ".local/share/opencode/auth.json"
    path.write_text(
        json.dumps(
            {
                "opencode-go": {"type": "api", "key": "stale-openai-shaped-key"},
                "opencode": {"type": "api", "key": "stale-openai-shaped-key"},
                "other": {"type": "api", "key": "keep-me"},
            }
        ),
        encoding="utf-8",
    )
    db = Path.home() / ".local/share/opencode/opencode.db"
    con = sqlite3.connect(db)
    con.execute(
        "CREATE TABLE credential ("
        "id TEXT PRIMARY KEY, integration_id TEXT, label TEXT, value TEXT, "
        "connector_id TEXT, method_id TEXT, active INTEGER, "
        "time_created INTEGER, time_updated INTEGER)"
    )
    stale = json.dumps({"type": "key", "key": "stale-openai-shaped-key"})
    for i, name in enumerate(("opencode-go", "opencode")):
        con.execute(
            "INSERT INTO credential (id, integration_id, label, value, time_created, time_updated) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (f"cred_{i}", name, "API key", stale, 1, 1),
        )
    con.commit()
    con.close()
    PY
    printf 'dummy-key\n' > "$HOME/.secrets/opencode-go-key"
    chmod 600 "$HOME/.secrets/opencode-go-key"
    ${wrapper}/bin/opencode beta > "$TMPDIR/present.out" 2> "$TMPDIR/present.err"
    test ! -s "$TMPDIR/present.err"
    grep -qF 'key=dummy-key' "$TMPDIR/present.out"
    grep -qF 'args=beta' "$TMPDIR/present.out"
    test ! -s "$NOTIFY_LOG"
    python3 - <<'PY'
    import json, os, sqlite3
    from pathlib import Path

    path = os.path.expanduser("~/.local/share/opencode/auth.json")
    data = json.load(open(path, encoding="utf-8"))
    assert data["opencode-go"]["key"] == "dummy-key", data
    assert data["opencode-go"]["type"] == "api", data
    assert data["opencode"]["key"] == "dummy-key", data
    assert data["other"]["key"] == "keep-me", data
    assert "stale-openai-shaped-key" not in json.dumps(data)

    db = Path.home() / ".local/share/opencode/opencode.db"
    assert db.is_file(), "expected sync-auth to leave or create opencode.db when seeded"
    con = sqlite3.connect(db)
    rows = {
        r[0]: json.loads(r[1])
        for r in con.execute("SELECT integration_id, value FROM credential")
    }
    con.close()
    assert rows["opencode-go"]["key"] == "dummy-key", rows
    assert rows["opencode"]["key"] == "dummy-key", rows
    assert "stale-openai-shaped-key" not in json.dumps(rows)
    PY

    : > "$NOTIFY_LOG"
    : > "$HOME/.secrets/opencode-go-key"
    ${wrapper}/bin/opencode gamma > "$TMPDIR/empty.out" 2> "$TMPDIR/empty.err"
    grep -qF 'missing or empty' "$TMPDIR/empty.err"
    grep -qF 'key=<unset>' "$TMPDIR/empty.out"
    grep -qF 'OpenCode: missing secret' "$NOTIFY_LOG"

    grep -qF '"{env:OPENCODE_GO_API_KEY}"' ${expectedConfig}
    grep -qF '"update":"disable"' ${expectedConfig}
    if grep -qF '{file:~/.secrets/opencode-go-key}' ${expectedConfig}; then
      echo 'rendered opencode config still references the secret file' >&2
      exit 1
    fi

    touch $out
  ''
