/** @jsxImportSource @opentui/solid */
import { createSignal } from "solid-js"
import type { VimMode } from "../session-nav/vim-mode.ts"
import { getCommand, getMode, subscribeCommand, subscribeMode } from "../session-nav/vim-mode.ts"
import { getHydraActive, subscribeHydra } from "../tab-hydra/hydra-mode.ts"

type Theme = {
  text: {
    action: { primary: { base: unknown } }
    feedback: { warning: { base: unknown }; info: { base: unknown } }
  }
}
type Context = {
  theme: Theme
  ui: { slot: (claim: Record<string, unknown>) => () => void }
}

const label = (mode: VimMode) => {
  if (mode === "normal") return "NORMAL"
  if (mode === "visual") return "VISUAL"
  if (mode === "visual-line") return "V-LINE"
  if (mode === "visual-chat") return "V-TURN"
  if (mode === "visual-copy") return "V-COPY"
  if (mode === "command") return "COMMAND"
  return "INSERT"
}

const indicatorColor = (tabMode: boolean, mode: VimMode, theme: Theme) => {
  if (tabMode) return theme.text.feedback.warning.base
  switch (mode) {
    case "normal":
    case "command":
      return theme.text.action.primary.base
    case "visual":
    case "visual-line":
    case "visual-chat":
    case "visual-copy":
      return theme.text.feedback.warning.base
    default:
      return theme.text.feedback.info.base
  }
}

export function createVimIndicatorPlugin() {
  return {
    id: "angst.vim-indicator",
    async setup(context: Context) {
      const [mode, setMode] = createSignal<VimMode>(getMode())
      const [command, setCommand] = createSignal(getCommand() ?? "")
      const [hydra, setHydra] = createSignal(getHydraActive())
      const off = subscribeMode((next) => setMode(next))
      const offCommand = subscribeCommand((next) => setCommand(next ?? ""))
      const offHydra = subscribeHydra((next) => setHydra(next))

      const unregister = context.ui.slot({
        append: "prompt.footer.status",
        render: () => {
          const value = mode()
          const tabMode = hydra()
          const color = indicatorColor(tabMode, value, context.theme)
          if (!tabMode && value === "command") return <text fg={color}>{`:${command()}`}</text>
          return <text fg={color}>{tabMode ? "TAB" : label(value)}</text>
        },
      })

      return () => {
        off()
        offCommand()
        offHydra()
        unregister()
      }
    },
  }
}

export default createVimIndicatorPlugin()
