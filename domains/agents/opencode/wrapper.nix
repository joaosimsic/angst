{
  pkgs,
  opencodePackage,
  notifySend ? pkgs.libnotify,
}:

let
  syncAuth = ./sync-auth.py;
in
pkgs.writeShellApplication {
  name = "opencode";
  runtimeInputs = [
    notifySend
    pkgs.python3
  ];
  text = ''
    secret="$HOME/.secrets/opencode-go-key"
    key=""
    if [ -r "$secret" ]; then
      key="$(<"$secret")"
    fi

    if [ -n "$key" ]; then
      export OPENCODE_GO_API_KEY="$key"
      auth_dir="''${XDG_DATA_HOME:-$HOME/.local/share}/opencode"
      auth_file="$auth_dir/auth.json"
      mkdir -p "$auth_dir"
      OPENCODE_AUTH_FILE="$auth_file" OPENCODE_GO_API_KEY="$key" python3 ${syncAuth}
    else
      printf 'opencode: warning: %s is missing or empty\n' "$secret" >&2
      notify-send -u normal -a opencode "OpenCode: missing secret" "$secret is missing or empty" >/dev/null 2>&1 || true
    fi

    export OPENCODE_DISABLE_AUTOUPDATE=true
    export LD_LIBRARY_PATH="${
      pkgs.lib.makeLibraryPath [ pkgs.libxcb ]
    }''${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    exec ${opencodePackage}/bin/opencode "$@"
  '';
}
