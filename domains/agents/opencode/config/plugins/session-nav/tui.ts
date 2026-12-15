import { createEngine, type Action, type Key } from "./vim-core.ts"
import { ChatVisual } from "./vim-chat.ts"
import { copyText } from "./vim-clipboard.ts"
import { CopyVisual } from "./vim-copy.ts"
import { publishCommand, publishMode, type VimMode } from "./vim-mode.ts"
import { VimPrompt, getPromptTarget } from "./vim-prompt.ts"

type KeyEvent = Key
type Route = { type?: string; sessionID?: string; id?: string; name?: string }
type Promotion = {
  list?: (id: string, location?: unknown) => readonly unknown[] | undefined
  get?: (id: string) => unknown
}
type Context = {
  location?: unknown
  renderer: {
    requestRender?: () => void
    readonly currentFocusedEditor?: unknown
    readonly root?: unknown
    getSelection?: () => { getSelectedText?: () => string } | null
    getSelectionContainer?: () => unknown
    startSelection?: (renderable: unknown, x: number, y: number) => void
    updateSelection?: (
      renderable: unknown,
      x: number,
      y: number,
      options?: { finishDragging?: boolean },
    ) => void
    clearSelection?: () => void
  }
  keymap: {
    layer: (factory: () => Record<string, unknown>) => void
    dispatch: (name: string, input?: string) => void
    mode: { current: () => string }
  }
  data: {
    on: (type: string, handler: (event: any) => void) => () => void
    session: {
      status: (id: string) => "idle" | "running"
      permission: Promotion
      form: Promotion
      message: {
        list: (id: string) => readonly any[]
        get: (sessionID: string, messageID: string) => any
      }
    }
  }
  ui: {
    toast: { show: (input: { title?: string; message: string; duration?: number; variant?: string }) => void }
    router: { current: () => Route | undefined }
  }
}

const HELP = "VIM: i insert · v visual/turn · gg/G top/bottom · ctrl+d/u half page · n/N message · :q quit"

const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("")
const SHIFTED_LETTERS = LETTERS.map((key) => `shift+${key}`)
const DIGITS = "0123456789".split("")
const PUNCTUATION = ["$", "^", '"', "'", "`", "(", ")", "[", "]", "{", "}", "?", ":", "shift+4", "shift+6", "shift+'", "shift+;", "shift+/"]
const SPECIAL = [
  "escape",
  "ctrl+[",
  "ctrl+c",
  "ctrl+d",
  "ctrl+u",
  "ctrl+f",
  "ctrl+b",
  "ctrl+n",
  "ctrl+p",
  "ctrl+r",
  "return",
  "tab",
  "shift+tab",
  "space",
  "backspace",
  "delete",
]
const KEYS = [...new Set([...LETTERS, ...SHIFTED_LETTERS, ...DIGITS, ...PUNCTUATION, ...SPECIAL])].join(",")

const isEscape = (key: KeyEvent) =>
  key.name === "escape" || key.name === "esc" || (key.ctrl === true && (key.name === "[" || key.name === "escape"))

const isTab = (key: KeyEvent) => key.name === "tab" || key.name === "backtab"

export function createSessionNavPlugin() {
  return {
    id: "angst.session-nav",
    async setup(context: Context) {
      const engine = createEngine("insert")
      const runSession = (command: string) => {
        if (!command) return false
        context.keymap.dispatch(command)
        return true
      }
      const prompt = () => getPromptTarget(context.renderer.currentFocusedEditor)
      const controller = new VimPrompt(
        () => prompt(),
        (command) => runSession(command),
        (command) => runSession(command),
      )

      let mode: VimMode = "insert"
      let activeKey: string | undefined
      let commandLine: string | undefined
      publishMode("insert")
      publishCommand(null)

      const setCommandLine = (value: string | undefined) => {
        commandLine = value
        publishCommand(value ?? null)
        context.renderer.requestRender?.()
      }

      const currentRoute = (): Route | undefined => context.ui.router.current()

      const routeKey = () => {
        const value = currentRoute()
        if (value?.type === "session") return value.sessionID ? `session:${value.sessionID}` : undefined
        if (value?.type === "home") return "home"
        return undefined
      }

      const sessionID = () => {
        const value = currentRoute()
        if (value?.type !== "session" || !value.sessionID) return undefined
        return value.sessionID
      }

      const sessionActive = () => {
        const id = sessionID()
        if (!id) return false
        return context.data.session.status(id) === "running"
      }

      const messages = (id: string) => {
        const list = context.data.session.message.list(id)
        return list
          .filter((message) => message?.type === "user" || message?.type === "assistant")
          .map((message) => ({ id: String(message.id), role: String(message.type) }))
      }

      const parts = (messageID: string) => {
        const id = sessionID()
        if (!id) return []
        const message = context.data.session.message.get(id, messageID)
        if (!message) return []
        if (message.type === "user") {
          return typeof message.text === "string" ? [{ type: "text", text: message.text }] : []
        }
        if (message.type !== "assistant" || !Array.isArray(message.content)) return []
        return message.content
          .filter((part: any) => part?.type === "text" && typeof part.text === "string")
          .map((part: any) => ({ type: "text", text: part.text }))
      }

      const chat = new ChatVisual({
        sessionID,
        renderer: context.renderer as any,
        messages,
        parts,
        requestRender: () => context.renderer.requestRender?.(),
      })
      const copyVisual = new CopyVisual({
        renderer: context.renderer as any,
        requestRender: () => context.renderer.requestRender?.(),
      })

      const hasPending = (id: string) => {
        const permissions = context.data.session.permission.list?.(id)?.length ?? 0
        const forms = context.data.session.form.list?.(id, context.location)?.length ?? 0
        return permissions > 0 || forms > 0
      }

      const baseMode = () => context.keymap.mode.current() ?? "base"

      const canEnter = () => {
        const key = routeKey()
        if (!key) return false
        if (baseMode() !== "base") return false
        const id = sessionID()
        if (!id) return true
        return !hasPending(id)
      }

      const canContinue = () => {
        if (!activeKey) return false
        if (routeKey() !== activeKey) return false
        if (baseMode() !== "base") return false
        const id = sessionID()
        if (!id) return true
        return !hasPending(id)
      }

      const toast = (message: string, duration = 5000, variant = "info") => {
        context.ui.toast.show({ title: "VIM", message, duration, variant })
      }

      const copySelection = (text: string, copied = "Copied turn") => {
        if (!text) {
          toast("No text selected", 2500)
          return
        }
        void copyText(text).then((ok) => {
          toast(ok ? copied : "Clipboard unavailable", ok ? 2000 : 4000, ok ? "success" : "warning")
        })
      }

      const setMode = (next: VimMode) => {
        mode = next
        const engineMode = next === "visual-chat" || next === "visual-copy" ? "visual" : next === "command" ? "normal" : next
        engine.setMode(engineMode)
        publishMode(next)
        if (next !== "command" && commandLine !== undefined) setCommandLine(undefined)
        if (next !== "visual-chat") chat.cancel()
        if (next !== "visual-copy") copyVisual.cancel()
        if (next === "insert" || next === "normal") controller.clearSelection()
        context.renderer.requestRender?.()
      }

      const exit = () => {
        if (mode === "insert") return
        activeKey = undefined
        setMode("insert")
        controller.reset()
        context.renderer.requestRender?.()
      }

      const openCommand = () => {
        setCommandLine("")
        setMode("command")
      }

      const apply = (actions: readonly Action[]) => {
        for (const action of actions) {
          switch (action.type) {
            case "mode":
              setMode(action.mode)
              break
            case "insert": {
              const result = controller.execute(action)
              setMode(result.mode ?? "insert")
              break
            }
            case "visual": {
              const target = prompt()
              const empty = !target || target.plainText.trim().length === 0
              if (empty && sessionID()) {
                if (action.line) {
                  if (!copyVisual.enter()) {
                    toast("No rendered chat lines", 2500)
                    break
                  }
                  setMode("visual-copy")
                  break
                }
                if (!chat.enter()) {
                  toast("No chat turns", 2500)
                  break
                }
                setMode("visual-chat")
                break
              }
              const result = controller.execute(action)
              setMode(result.mode ?? (action.line ? "visual-line" : "visual"))
              break
            }
            case "visualOperator": {
              const result = controller.execute(action)
              setMode(result.mode ?? "normal")
              break
            }
            case "operator": {
              const result = controller.execute(action)
              if (result.mode) setMode(result.mode)
              break
            }
            case "changeChar":
            case "changeLine": {
              const result = controller.execute(action)
              setMode(result.mode ?? "insert")
              break
            }
            case "commandLine":
              openCommand()
              break
            case "help":
              toast(HELP, 8000)
              break
            default:
              controller.execute(action)
              break
          }
        }
      }

      const appendCommand = (key: KeyEvent) => {
        const printable = !key.ctrl && !key.meta && !key.super && !key.hyper
        const sequence = printable && typeof key.sequence === "string" ? key.sequence : undefined
        let text: string | undefined
        if (sequence && Array.from(sequence).length === 1 && sequence >= " " && sequence !== "\x7f") text = sequence
        else if (printable && key.name === "space") text = " "
        else if (printable && key.name.length === 1) text = key.name
        if (!text) return false
        setCommandLine((commandLine ?? "") + text)
        return true
      }

      const handleCommandKey = (key: KeyEvent): boolean => {
        if (!canContinue()) {
          exit()
          return false
        }
        if (isEscape(key)) {
          setMode("normal")
          return true
        }
        const name = key.name === "enter" ? "return" : key.name === "esc" ? "escape" : key.name
        if (name === "return") {
          const input = (commandLine ?? "").trim()
          if (!input) {
            setMode("normal")
            return true
          }
          if (input === "q" || input === "q!") {
            setMode("normal")
            runSession("app.exit")
            return true
          }
          toast(`Unknown command: :${input}`, 2500, "warning")
          setMode("normal")
          return true
        }
        if (name === "backspace") {
          const chars = Array.from(commandLine ?? "")
          chars.pop()
          setCommandLine(chars.join(""))
          return true
        }
        if (name === "delete" || key.ctrl || key.meta || key.super || key.hyper) return true
        appendCommand(key)
        return true
      }

      const handleCtrlC = (): boolean => {
        if (mode === "command") {
          setMode("normal")
          return true
        }
        if (mode === "visual-chat" || mode === "visual-copy") {
          setMode("normal")
          return true
        }
        if (mode === "insert") {
          if (canEnter()) {
            activeKey = routeKey()
            setMode("normal")
          }
          return true
        }
        const target = prompt()
        if (target && target.plainText.length > 0) runSession("prompt.clear")
        setMode("normal")
        return true
      }

      const handleKey = (key: KeyEvent): boolean => {
        if (key.ctrl && key.name === "c") return handleCtrlC()
        if (mode === "command") return handleCommandKey(key)

        if (mode === "visual-chat") {
          if (!canContinue()) {
            exit()
            return false
          }
          const result = chat.handle(key)
          if (result === "exit") {
            setMode("normal")
            return true
          }
          if (result === "copy") {
            const text = chat.selectedText()
            setMode("normal")
            copySelection(text)
          }
          return true
        }

        if (mode === "visual-copy") {
          if (!canContinue()) {
            exit()
            return false
          }
          const result = copyVisual.handle(key)
          if (result === "exit") {
            setMode("normal")
            return true
          }
          if (result === "copy") {
            const text = copyVisual.selectedText()
            setMode("normal")
            copySelection(text, "Copied lines")
          }
          return true
        }

        if (mode === "insert") {
          if (!isEscape(key)) return false
          if (!canEnter()) return false
          activeKey = routeKey()
          setMode("normal")
          return true
        }

        if (!canContinue()) {
          exit()
          return false
        }

        if (mode === "normal" && isEscape(key)) {
          const state = engine.state()
          if (!state.pending && !state.operator && !state.count && sessionActive()) {
            if (runSession("session.interrupt")) return true
          }
        }

        if (isTab(key)) {
          const state = engine.state()
          if (!state.pending && !state.operator && !state.count) return false
        }

        if (
          mode === "normal" &&
          key.name === "t" &&
          !key.ctrl &&
          !key.meta &&
          !key.shift &&
          !key.super &&
          !key.hyper
        ) {
          const state = engine.state()
          if (!state.pending && !state.operator && !state.count && runSession("angst.tabHydra.open")) return true
        }

        if (
          mode === "normal" &&
          key.name.toLowerCase() === "p" &&
          !key.ctrl &&
          !key.meta &&
          !key.super &&
          !key.hyper
        ) {
          engine.setMode("normal")
          return runSession("prompt.paste")
        }

        const result = engine.handle(key)
        apply(result.actions)
        return true
      }

      context.keymap.layer(() => ({
        mode: "global",
        priority: 1000,
        commands: [
          {
            id: "angst.sessionNav.key",
            title: "Vim session navigation key",
            bind: KEYS,
            run: (_input: string | undefined, event?: KeyEvent) => {
              if (!event) return false
              return handleKey(event) ? undefined : false
            },
          },
        ],
      }))

      const offEvents = [
        context.data.on("permission.asked", (event) => {
          if (activeKey && event?.data?.sessionID === sessionID()) exit()
        }),
        context.data.on("form.created", (event) => {
          if (activeKey && event?.data?.form?.sessionID === sessionID()) exit()
        }),
      ]

      return () => {
        offEvents.forEach((off) => off())
        activeKey = undefined
        commandLine = undefined
        chat.cancel()
        copyVisual.cancel()
        controller.reset()
        publishCommand(null)
        publishMode("insert")
      }
    },
  }
}

export default createSessionNavPlugin()
