{
  pkgs,
  opencodePackage,
  olderThanDays,
}:

pkgs.writeShellApplication {
  name = "opencode-prune";
  runtimeInputs = with pkgs; [
    bash
    coreutils
    findutils
    gawk
    gnugrep
    jq
    procps
    sqlite
  ];
  text = ''
    set -euo pipefail

    OLDER_DAYS=${toString olderThanDays}
    OPENCODE_BIN="${opencodePackage}/bin/opencode"
    DATA="''${XDG_DATA_HOME:-$HOME/.local/share}/opencode"
    TMP_BASE="''${TMPDIR:-/tmp}/opencode"

    DB="$("$OPENCODE_BIN" debug paths db 2>/dev/null || true)"
    if [ -z "''${DB:-}" ]; then
      DB="$DATA/opencode.db"
    fi

    has_active_clients() {
      pgrep -af 'opencode' 2>/dev/null \
        | grep -v -E 'opencode-prune|serve --service|pgrep' \
        | grep -q 'opencode'
    }

    now="$(date +%s)"
    cutoff_ms=$(( (now - OLDER_DAYS * 86400) * 1000 ))

    echo "opencode-prune: days=$OLDER_DAYS cutoff_ms=$cutoff_ms db=$DB" >&2

    # Stop the shared service only when no live clients will immediately respawn it.
    if ! has_active_clients; then
      "$OPENCODE_BIN" service stop >/dev/null 2>&1 || true
    fi

    count=0
    if [ -f "$DB" ]; then
      ids="$(sqlite3 "$DB" "PRAGMA busy_timeout=5000; SELECT id FROM session_v2 WHERE time_updated < $cutoff_ms;" 2>/dev/null || true)"
      if [ -n "''${ids:-}" ]; then
        while IFS= read -r sid; do
          [ -n "''${sid:-}" ] || continue
          "$OPENCODE_BIN" --standalone session delete "$sid" >/dev/null 2>&1 || \
            sqlite3 "$DB" "PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; DELETE FROM session_v2 WHERE id = '$sid';" >/dev/null 2>&1 || true
          count=$((count + 1))
        done <<< "$ids"
      fi
      echo "opencode-prune: sessions deleted: $count" >&2
    else
      echo "opencode-prune: no db at $DB, skipping session delete" >&2
    fi

    # Sidecar cleanup.
    if [ -d "$DATA/snapshot" ]; then
      find "$DATA/snapshot" -type f -mtime +"$OLDER_DAYS" -delete 2>/dev/null || true
      find "$DATA/snapshot" -mindepth 1 -type d -empty -delete 2>/dev/null || true
    fi
    if [ -d "$DATA/tool-output" ]; then
      find "$DATA/tool-output" -type f -mtime +"$OLDER_DAYS" -delete 2>/dev/null || true
    fi
    if [ -f "$DATA/log/opencode.log" ]; then
      truncate -s 0 "$DATA/log/opencode.log" 2>/dev/null || true
    fi
    rm -rf "$TMP_BASE/backup" 2>/dev/null || true
    if [ -d "$TMP_BASE" ]; then
      find "$TMP_BASE" -mindepth 1 -mtime +"$OLDER_DAYS" -exec rm -rf {} + 2>/dev/null || true
    fi

    # Reclaim freelist pages left by deletes only when idle (no active clients).
    if [ -f "$DB" ] && [ "$count" -gt 0 ]; then
      if has_active_clients; then
        echo "opencode-prune: active opencode clients detected, skipping service stop and VACUUM" >&2
      else
        "$OPENCODE_BIN" service stop >/dev/null 2>&1 || true
        sqlite3 "$DB" "PRAGMA busy_timeout=5000; PRAGMA wal_checkpoint(TRUNCATE);" >/dev/null 2>&1 || true
        sqlite3 "$DB" "PRAGMA busy_timeout=30000; VACUUM;" >/dev/null 2>&1 || true
        sqlite3 "$DB" "PRAGMA journal_mode=WAL;" >/dev/null 2>&1 || true
      fi
    fi

    echo "opencode-prune: done" >&2
  '';
}
