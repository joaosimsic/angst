{
  pkgs,
  inputs,
}:

let
  flake = inputs.opencode-v2;
  system = pkgs.stdenv.hostPlatform.system;
  upstream = flake.inputs.nixpkgs.legacyPackages.${system};
  rev = "9bbb8ce";
  node_modules = upstream.callPackage "${flake.outPath}/nix/node_modules.nix" {
    inherit rev;
    hash = "sha256-+GgLX4lq8fPOJVoDGp220uiCTLB0ZwrBkcNo36q9MZU=";
  };
in
upstream.callPackage "${flake.outPath}/nix/opencode.nix" {
  inherit node_modules;
}
