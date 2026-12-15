{
  config,
  lib,
  pkgs,
  inputs ? { },
  ...
}:

let
  cfg = config.domains.agents.opencode;
  opencodeSystem = pkgs.stdenv.hostPlatform.system;
  opencodePackage =
    if inputs ? "opencode-v2" && builtins.hasAttr opencodeSystem inputs."opencode-v2".packages then
      import ./package.nix {
        inherit pkgs inputs;
      }
    else
      throw "domains.agents.opencode requires the opencode-v2 flake input with a package for ${opencodeSystem}";
  opencode = import ./wrapper.nix {
    inherit pkgs opencodePackage;
  };
  prune = import ./prune.nix {
    inherit pkgs;
    inherit opencodePackage;
    olderThanDays = cfg.prune.olderThanDays;
  };
in
{
  options.domains.agents.opencode.prune = {
    enable = lib.mkOption {
      type = lib.types.bool;
      default = true;
      description = "Auto-delete OpenCode sessions and sidecars older than olderThanDays.";
    };

    olderThanDays = lib.mkOption {
      type = lib.types.ints.between 1 3650;
      default = 7;
      description = "Age threshold for opencode-prune.";
    };
  };

  config = lib.mkIf cfg.enable {
    home.packages = [ opencode pkgs.rtk ] ++ lib.optional cfg.prune.enable prune;

    xdg.configFile = (import ./skills.nix { inherit lib pkgs; }) // {
      "opencode/plugins" = {
        source = ./config/plugins;
        recursive = true;
      };
    };

    systemd = {
      user = {
        services = {
          opencode-prune = lib.mkIf cfg.prune.enable {
            Unit = {
              Description = "Delete OpenCode sessions and sidecars older than ${toString cfg.prune.olderThanDays} days";
            };
            Service = {
              Type = "oneshot";
              ExecStart = "${prune}/bin/opencode-prune";
            };
          };
        };

        timers.opencode-prune = lib.mkIf cfg.prune.enable {
          Unit = {
            Description = "Daily OpenCode session prune";
          };
          Timer = {
            OnCalendar = "daily";
            OnBootSec = "5min";
            Persistent = true;
            Unit = "opencode-prune.service";
          };
          Install.WantedBy = [ "timers.target" ];
        };
      };
    };
  };
}
