{
  pkgs,
  cliConfig,
}:

let
  expectedConfig = pkgs.writeText "opencode-cli.json" cliConfig;
in
pkgs.runCommand "check-opencode-tab-hydra"
  {
    nativeBuildInputs = [ pkgs.bun ];
  }
  ''
    export HOME=$TMPDIR/home
    mkdir -p "$HOME" work/checks work/domains/agents/opencode/config/plugins/tab-hydra
    cp ${./opencode-tab-hydra.test.ts} work/checks/opencode-tab-hydra.test.ts
    cp ${../domains/agents/opencode/config/plugins/tab-hydra/hydra.ts} work/domains/agents/opencode/config/plugins/tab-hydra/hydra.ts
    cp ${../domains/agents/opencode/config/plugins/tab-hydra/hydra-mode.ts} work/domains/agents/opencode/config/plugins/tab-hydra/hydra-mode.ts
    cp ${../domains/agents/opencode/config/plugins/tab-hydra/tui.tsx} work/domains/agents/opencode/config/plugins/tab-hydra/tui.tsx
    grep -Fq '"app.exit":"none"' ${expectedConfig}
    grep -Fq '"agent.cycle":"tab"' ${expectedConfig}
    grep -Fq '"agent.cycle.reverse":"shift+tab"' ${expectedConfig}
    grep -Fq '"session.tab.close":"none"' ${expectedConfig}
    grep -Fq '"terminal.toggle":"none"' ${expectedConfig}
    cd work
    bun test checks/opencode-tab-hydra.test.ts
    bun build domains/agents/opencode/config/plugins/tab-hydra/tui.tsx \
      --target=bun \
      --outfile=tab-hydra.js \
      --external solid-js \
      --external '@opentui/solid/jsx-runtime' \
      --external '@opentui/solid/jsx-dev-runtime' \
      --external '@opencode/plugin/tui'
    touch $out
  ''
