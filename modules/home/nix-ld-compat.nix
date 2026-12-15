{ lib, pkgs, ... }:

let
  inherit (import ../../lib/nix-ld.nix { inherit lib pkgs; })
    nixLibs
    nixLdPath
    ;
in
{
  home.packages = [
    pkgs.nix-ld
    pkgs.xclip
    pkgs.xsel
    pkgs.wl-clipboard
  ]
  ++ nixLibs;

  home.sessionVariables = {
    NIX_LD_LIBRARY_PATH = lib.mkDefault "${nixLdPath}:\${NIX_LD_LIBRARY_PATH:+:$NIX_LD_LIBRARY_PATH}";
    NIX_LD = lib.mkDefault "${pkgs.stdenv.cc.bintools.dynamicLinker}";
  };
}
