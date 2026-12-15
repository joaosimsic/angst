{
  pkgs,
  lib,
  hostList,
  ...
}:

let
  nixosHosts = lib.filter (h: h.type == "nixos") hostList;
  representative =
    let
      preferred = lib.findFirst (h: h.hostname == "nixos") null nixosHosts;
    in
    if preferred != null then
      preferred
    else if nixosHosts != [ ] then
      builtins.head nixosHosts
    else if hostList != [ ] then
      builtins.head hostList
    else
      null;

  allPkgs = if representative != null then representative.scan.allToolchainPackages else [ ];
  findBy = pat: lib.findFirst (p: builtins.match pat (p.name or "") != null) null allPkgs;
  pythonWrap = findBy "python3-nix-ld-wrap.*";
  nodeWrap = findBy "nodejs-nix-ld-wrap.*";

  inherit (import ../lib/nix-ld.nix { inherit lib pkgs; }) nixLdPath;
  # makeWrapper --prefix splits colon paths into per-dir snippets; assert the
  # gcc lib dir (libstdc++) appears rather than the joined nixLdPath string.
  gccLib = "${pkgs.stdenv.cc.cc.lib}/lib";
  pyVer = pkgs.python3.pythonVersion;
in
pkgs.runCommand "check-python-wheel-compat"
  {
    nativeBuildInputs = [
      pkgs.bash
      pkgs.coreutils
      pkgs.gnugrep
    ];
  }
  ''
    set -euo pipefail

    ${lib.optionalString (pythonWrap == null) ''
      echo "FAIL: python3-nix-ld-wrap missing from representative host packages"
      exit 1
    ''}
    ${lib.optionalString (nodeWrap == null) ''
      echo "FAIL: nodejs-nix-ld-wrap missing from representative host packages"
      exit 1
    ''}

    PY=${if pythonWrap == null then "/nonexistent" else "${pythonWrap}"}
    NODE=${if nodeWrap == null then "/nonexistent" else "${nodeWrap}"}
    GCC_LIB=${lib.escapeShellArg gccLib}
    WRAP_BIN="$PY/bin/python${pyVer}"

    echo "==> wrapped python prefixes LD_LIBRARY_PATH with gcc lib"
    if [ ! -e "$WRAP_BIN" ]; then
      echo "FAIL: missing $WRAP_BIN"
      ls -la "$PY/bin" || true
      exit 1
    fi
    grep -q "LD_LIBRARY_PATH" "$WRAP_BIN"
    grep -F "$GCC_LIB" "$WRAP_BIN"
    test -e "$GCC_LIB/libstdc++.so.6"
    echo "PASS: python wrapper carries gcc libstdc++ path"

    echo "==> wrapped python can dlopen libstdc++ (env -i, wrapper supplies LD)"
    env -i PATH="$PY/bin:${pkgs.coreutils}/bin" HOME=/tmp \
      "$WRAP_BIN" -c 'import ctypes, os, sys
lp = os.environ.get("LD_LIBRARY_PATH", "")
assert lp, "LD_LIBRARY_PATH empty inside wrapped python"
cands = [d + "/libstdc++.so.6" for d in lp.split(":") if d]
lib = next((c for c in cands if os.path.exists(c)), None)
assert lib, f"libstdc++.so.6 not found on {lp}"
ctypes.CDLL(lib)
print("dlopen OK", lib)'

    echo "==> wrapped node prefixes LD_LIBRARY_PATH with gcc lib"
    grep -q "LD_LIBRARY_PATH" "$NODE/bin/node"
    grep -F "$GCC_LIB" "$NODE/bin/node"
    echo "PASS: node wrapper carries gcc libstdc++ path"

    # Keep nixLdPath referenced so drift from lib/nix-ld.nix still rebuilds this check.
    echo "nixLdPath=${lib.escapeShellArg nixLdPath}" >/dev/null

    touch $out
  ''
