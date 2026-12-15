/** @jsxImportSource @opentui/solid */
import { For, Show, createSignal } from "solid-js"
import { HINT_LINES, HYDRA_BINDING_KEYS, resolveKey, runAction } from "./hydra.ts"
import { setHydraActive } from "./hydra-mode.ts"

type KeyEvent = {
  name: string
  ctrl?: boolean
  shift?: boolean
  meta?: boolean
  super?: boolean
  hyper?: boolean
}

type Tabs = {
  list: () => readonly { sessionID: string; title?: string; active: boolean }[]
  focus: (sessionID: string) => boolean
  move: (sessionID: string, index: number) => boolean
}

type Theme = {
  text: {
    base: unknown
    muted: unknown
    feedback: { warning: { base: unknown } }
  }
  background: { raised: { base: unknown } }
}

type Context = {
  theme: Theme
  renderer?: { requestRender?: () => void }
  keymap: {
    layer: (factory: () => Record<string, unknown>) => void
    dispatch: (name: string, input?: string) => void
  }
  ui: {
    tabs: Tabs
    slot: (claim: Record<string, unknown>) => () => void
  }
}

export function createTabHydraPlugin() {
  return {
    id: "angst.tab-hydra",
    async setup(context: Context) {
      const [active, setActive] = createSignal(false)
      const [hint, setHint] = createSignal(false)
      const render = () => context.renderer?.requestRender?.()

      const stop = () => {
        setActive(false)
        setHint(false)
        setHydraActive(false)
        render()
      }

      const tabs = {
        list: () => context.ui.tabs.list(),
        focus: (sessionID: string) => context.ui.tabs.focus(sessionID),
        move: (sessionID: string, index: number) => context.ui.tabs.move(sessionID, index),
        dispatch: (command: string) => context.keymap.dispatch(command),
      }

      context.keymap.layer(() => ({
        mode: "global",
        priority: 1100,
        commands: [
          {
            id: "angst.tabHydra.open",
            title: "Tab hydra",
            group: "Session",
            run: () => {
              setActive(true)
              setHint(false)
              setHydraActive(true)
              render()
            },
          },
          {
            id: "angst.tabHydra.key",
            title: "Tab hydra key",
            group: "Session",
            enabled: () => active(),
            bind: HYDRA_BINDING_KEYS,
            run: (_input: string | undefined, event?: KeyEvent) => {
              if (!active() || !event) return false
              const result = resolveKey(event)
              if (result.type === "exit") {
                stop()
                return
              }
              if (result.type === "hint") {
                setHint((value) => !value)
                render()
                return
              }
              if (result.type === "action") runAction(result.action, tabs)
              render()
            },
          },
        ],
      }))

      const unregisterHint = context.ui.slot({
        append: "app",
        render: () => (
          <Show when={active() && hint()}>
            <box
              position="absolute"
              zIndex={1000}
              right={2}
              bottom={4}
              flexDirection="column"
              border={["top", "bottom", "left", "right"]}
              borderColor={context.theme.text.feedback.warning.base}
              backgroundColor={context.theme.background.raised.base}
              paddingLeft={2}
              paddingRight={2}
            >
              <text fg={context.theme.text.feedback.warning.base}>Tab</text>
              <For each={HINT_LINES}>
                {(line) => (
                  <text fg={context.theme.text.base}>
                    {line.key.padEnd(4)} {line.label}
                  </text>
                )}
              </For>
            </box>
          </Show>
        ),
      })

      return () => {
        unregisterHint()
        stop()
      }
    },
  }
}

export default createTabHydraPlugin()
