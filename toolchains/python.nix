{ pkgs, lib }:

let
  inherit (import ../lib/toolchain.nix { inherit lib pkgs; }) mkToolchain;
  inherit (import ../lib/nix-ld.nix { inherit lib pkgs; }) wrapBins;

  # Nix python does not use nix-ld; manylinux wheels (greenlet, …) need
  # libstdc++ at dlopen time. Wrap the versioned binary — python/python3 are
  # symlinks to it inside the join, so they inherit the prefix.
  python3 = wrapBins {
    pkg = pkgs.python3;
    bins = [ "python${pkgs.python3.pythonVersion}" ];
    name = "python3-nix-ld-wrap";
  };
in
mkToolchain {
  runtime = [ python3 ];
  packageManager = with pkgs; [
    python3Packages.pip
    uv
  ];
  lsp = with pkgs; [ pyright ];
  formatter = with pkgs; [ black ];
  linter = with pkgs; [ pylint ];
  treesitter = with pkgs.tree-sitter-grammars; [ tree-sitter-python ];
  editor.lsp.pyright = {
    command = [
      "pyright-langserver"
      "--stdio"
    ];
    extensions = [ ".py" ];
  };
}
