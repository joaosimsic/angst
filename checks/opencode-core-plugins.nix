{
  pkgs,
}:

pkgs.runCommand "check-opencode-core-plugins"
  {
    nativeBuildInputs = [ pkgs.bun ];
  }
  ''
    export HOME=$TMPDIR/home
    mkdir -p "$HOME" work/checks work/domains/agents/opencode/config/plugins/caveman work/domains/agents/opencode/config/plugins/rtk
    cp ${./opencode-core-plugins.test.ts} work/checks/opencode-core-plugins.test.ts
    cp ${../domains/agents/opencode/config/plugins/caveman/index.ts} work/domains/agents/opencode/config/plugins/caveman/index.ts
    cp ${../domains/agents/opencode/config/plugins/rtk/index.ts} work/domains/agents/opencode/config/plugins/rtk/index.ts
    cd work
    bun test checks/opencode-core-plugins.test.ts
    touch $out
  ''
