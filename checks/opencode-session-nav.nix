{
  pkgs,
}:

pkgs.runCommand "check-opencode-session-nav"
  {
    nativeBuildInputs = [ pkgs.bun ];
  }
  ''
    export HOME=$TMPDIR/home
    mkdir -p "$HOME" work/checks work/domains/agents/opencode/config/plugins/session-nav work/domains/agents/opencode/config/plugins/vim-indicator work/domains/agents/opencode/config/plugins/tab-hydra
    cp ${./opencode-session-nav.test.ts} work/checks/opencode-session-nav.test.ts
    cp ${../domains/agents/opencode/config/plugins/tab-hydra/hydra-mode.ts} work/domains/agents/opencode/config/plugins/tab-hydra/hydra-mode.ts
    cp ${../domains/agents/opencode/config/plugins/session-nav/tui.ts} work/domains/agents/opencode/config/plugins/session-nav/tui.ts
    cp ${../domains/agents/opencode/config/plugins/session-nav/vim-core.ts} work/domains/agents/opencode/config/plugins/session-nav/vim-core.ts
    cp ${../domains/agents/opencode/config/plugins/session-nav/vim-chat.ts} work/domains/agents/opencode/config/plugins/session-nav/vim-chat.ts
    cp ${../domains/agents/opencode/config/plugins/session-nav/vim-clipboard.ts} work/domains/agents/opencode/config/plugins/session-nav/vim-clipboard.ts
    cp ${../domains/agents/opencode/config/plugins/session-nav/vim-copy.ts} work/domains/agents/opencode/config/plugins/session-nav/vim-copy.ts
    cp ${../domains/agents/opencode/config/plugins/session-nav/vim-mode.ts} work/domains/agents/opencode/config/plugins/session-nav/vim-mode.ts
    cp ${../domains/agents/opencode/config/plugins/session-nav/vim-prompt.ts} work/domains/agents/opencode/config/plugins/session-nav/vim-prompt.ts
    cp ${../domains/agents/opencode/config/plugins/vim-indicator/tui.tsx} work/domains/agents/opencode/config/plugins/vim-indicator/tui.tsx
    cd work
    bun test checks/opencode-session-nav.test.ts
    bun build domains/agents/opencode/config/plugins/vim-indicator/tui.tsx \
      --target=bun \
      --outfile=vim-indicator.js \
      --external solid-js \
      --external '@opentui/solid/jsx-runtime' \
      --external '@opentui/solid/jsx-dev-runtime' \
      --external '@opencode/plugin/tui'
    touch $out
  ''
