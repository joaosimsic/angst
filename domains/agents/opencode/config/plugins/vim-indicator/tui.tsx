/** @jsxImportSource @opentui/solid */
import { createSignal } from "solid-js"
import type { VimMode } from "../session-nav/vim-mode.ts"
import { getMode, subscribeMode } from "../session-nav/vim-mode.ts"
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
  return "INSERT"
}

export function createVimIndicatorPlugin() {
  return {
    id: "angst.vim-indicator",
    async setup(context: Context) {
      const [mode, setMode] = createSignal<VimMode>(getMode())
      const [hydra, setHydra] = createSignal(getHydraActive())
      const off = subscribeMode((next) => setMode(next))
      const offHydra = subscribeHydra((next) => setHydra(next))

      const unregister = context.ui.slot({
        append: "prompt.footer.status",
        render: () => {
          const value = mode()
          const theme = context.theme
          const color =
            value === "normal"
              ? theme.text.action.primary.base
              : value === "visual" || value === "visual-line" || value === "visual-chat" || value === "visual-copy"
                ? theme.text.feedback.warning.base
                : theme.text.feedback.info.base
          return <text fg={color}>{hydra() ? "TAB" : label(value)}</text>
        },
      })

      return () => {
        off()
        offHydra()
        unregister()
      }
    },
  }
}

export default createVimIndicatorPlugin()
