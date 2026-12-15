{ lib, pkgs }:

let
  # Shared with modules/home/nix-ld-compat.nix: libs that unpatched ELFs need via
  # nix-ld, and that Nix interpreters need when they dlopen manylinux wheels /
  # native addons (greenlet, node addons, …). Keep the lists identical.
  nixLibs = with pkgs; [
    stdenv.cc.cc
    libffi
    zlib
    zstd
  ];
  nixLdPath = lib.makeLibraryPath nixLibs;

  # Wrap selected bins of a package so only those processes get LD_LIBRARY_PATH
  # (never session-global — see checks/session-env.nix). Uses symlinkJoin so the
  # rest of the package (npm, idle, …) stays on PATH unchanged.
  # hiPrio: other toolchains/domains may still add the bare pkg (e.g. markdown
  # ships nodejs); the wrap must win home-manager-path collisions.
  wrapBins =
    {
      pkg,
      bins,
      name ? "${pkg.pname or "pkg"}-nix-ld-wrap",
    }:
    lib.hiPrio (
      pkgs.symlinkJoin {
        inherit name;
        paths = [ pkg ];
        nativeBuildInputs = [ pkgs.makeWrapper ];
        postBuild = lib.concatMapStringsSep "\n" (b: ''
          if [ ! -e "$out/bin/${b}" ]; then
            echo "wrapBins: missing $out/bin/${b} in ${name}" >&2
            exit 1
          fi
          wrapProgram "$out/bin/${b}" --prefix LD_LIBRARY_PATH : ${lib.escapeShellArg nixLdPath}
        '') bins;
      }
    );
in
{
  inherit
    nixLibs
    nixLdPath
    wrapBins
    ;
}
