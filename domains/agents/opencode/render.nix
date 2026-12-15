{
  themesLib,
  themeName,
  ...
}:

let
  t = themesLib.get themeName;
  p = t.palette;

  diffAlpha = if t.isDark then 0.22 else 0.14;
  tint =
    base: color:
    let
      mixed = themesLib.mix {
        from = base;
        to = color;
        weight = diffAlpha;
      };
    in
    "#${mixed}";

  theme = builtins.toJSON {
    theme = {
      primary = "#${p.accent.base}";
      secondary = "#${p.foreground.variant}";
      accent = "#${p.accent.base}";
      error = "#${t.ansi.error}";
      warning = "#${t.ansi.warn}";
      success = "#${t.ansi.success}";
      info = "#${t.ansi.info}";
      text = "#${p.foreground.variant}";
      textMuted = "#${p.dim}";
      background = "#${p.background.base}";
      backgroundPanel = "#${p.background.variant}";
      backgroundElement = "#${p.background.variant}";
      border = "#${p.foreground.base}";
      borderActive = "#${p.accent.base}";
      borderSubtle = "#${p.accent.base}";
      diffAdded = "#${t.ansi.success}";
      diffRemoved = "#${t.ansi.error}";
      diffContext = "#${p.background.variant}";
      diffHunkHeader = "#${p.foreground.base}";
      diffHighlightAdded = "#${t.ansi.success}";
      diffHighlightRemoved = "#${t.ansi.error}";
      diffAddedBg = tint p.background.base t.ansi.success;
      diffRemovedBg = tint p.background.base t.ansi.error;
      diffContextBg = "#${p.background.variant}";
      diffLineNumber = "#${p.foreground.variant}";
      diffAddedLineNumberBg = tint p.background.variant t.ansi.success;
      diffRemovedLineNumberBg = tint p.background.variant t.ansi.error;
      markdownText = "#${p.foreground.variant}";
      markdownHeading = "#${p.accent.base}";
      markdownLink = "#${p.foreground.variant}";
      markdownLinkText = "#${p.accent.base}";
      markdownCode = "#${p.surface.variant}";
      markdownBlockQuote = "#${p.dim}";
      markdownEmph = "#${p.accent.base}";
      markdownStrong = "#${p.foreground.variant}";
      markdownHorizontalRule = "#${p.accent.base}";
      markdownListItem = "#${p.accent.base}";
      markdownListEnumeration = "#${p.accent.base}";
      markdownImage = "#${p.foreground.variant}";
      markdownImageText = "#${p.accent.base}";
      markdownCodeBlock = "#${p.foreground.variant}";
      syntaxComment = "#${p.dim}";
      syntaxKeyword = "#${p.accent.base}";
      syntaxFunction = "#${p.foreground.variant}";
      syntaxVariable = "#${p.foreground.variant}";
      syntaxString = "#${p.foreground.variant}";
      syntaxNumber = "#${p.accent.base}";
      syntaxType = "#${p.foreground.base}";
      syntaxOperator = "#${p.foreground.base}";
      syntaxPunctuation = "#${p.foreground.base}";
    };
  };

  cliConfig = builtins.toJSON {
    "$schema" = "https://opencode.ai/v2/cli.json";
    theme = {
      name = "angst";
      mode = "system";
    };
    keybinds = {
      "app.exit" = "none";
      "session.half.page.up" = "ctrl+u";
      "session.half.page.down" = "ctrl+d";
      "agent.cycle" = "tab";
      "agent.cycle.reverse" = "shift+tab";
      "terminal.toggle" = "none";
      "session.tab.close" = "none";
      "prompt.paste" = "ctrl+v,ctrl+shift+v";
    };
    attention = {
      notifications = true;
      sound = true;
      volume = 0.4;
      sound_pack = "opencode.default";
    };
    terminal = {
      title = true;
    };
  };

  opencodeConfig = builtins.toJSON {
    "$schema" = "https://opencode.ai/config.json";
    update = "disable";
    compaction = {
      auto = true;
      buffer = 10000;
    };
    providers = {
      "opencode-go" = {
        settings = {
          apiKey = "{env:OPENCODE_GO_API_KEY}";
        };
      };
    };
    permissions = [
      {
        action = "external_directory";
        resource = "*";
        effect = "ask";
      }
      {
        action = "external_directory";
        resource = "/tmp/**";
        effect = "allow";
      }
      {
        action = "external_directory";
        resource = "/nix/**";
        effect = "allow";
      }
    ];
    agents = {
      "Auto" = {
        description = "Auto-approve all permission requests.";
        mode = "primary";
        color = "#${t.ansi.warn}";
        permissions = [
          {
            action = "*";
            resource = "*";
            effect = "allow";
          }
        ];
      };
    };
  };
in
[
  {
    path = "domains/agents/opencode/config/cli.json";
    text = cliConfig;
  }
  {
    path = "domains/agents/opencode/config/themes/angst.json";
    text = theme;
  }
  {
    path = "domains/agents/opencode/config/opencode.jsonc";
    text = opencodeConfig;
  }
]
