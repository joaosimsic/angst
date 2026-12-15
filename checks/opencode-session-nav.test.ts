import { CopyVisual } from "../domains/agents/opencode/config/plugins/session-nav/vim-copy.ts"
import { describe, expect, test } from "bun:test"
import plugin from "../domains/agents/opencode/config/plugins/session-nav/tui.ts"
import { ChatVisual } from "../domains/agents/opencode/config/plugins/session-nav/vim-chat.ts"
import {
  getCommand,
  getMode,
  publishCommand,
  publishMode,
  subscribeCommand,
  subscribeMode,
} from "../domains/agents/opencode/config/plugins/session-nav/vim-mode.ts"

type KeyInput = {
  name: string
  sequence?: string
  ctrl?: boolean
  shift?: boolean
  meta?: boolean
  super?: boolean
}

type Prompt = ReturnType<typeof fakePrompt>

function fakePrompt(initial = "", cursor = 0) {
  let text = initial
  let offset = Math.max(0, Math.min(cursor, initial.length))
  let selection: { start: number; end: number } | null = null
  const history: Array<{ text: string; offset: number }> = []
  const redo: Array<{ text: string; offset: number }> = []

  const save = () => {
    history.push({ text, offset })
    redo.length = 0
  }
  const clamp = (value: number) => Math.max(0, Math.min(value, text.length))

  return {
    get plainText() {
      return text
    },
    get cursorOffset() {
      return offset
    },
    set cursorOffset(value: number) {
      offset = clamp(value)
    },
    getSelectedText() {
      if (!selection) return ""
      return text.slice(Math.min(selection.start, selection.end), Math.max(selection.start, selection.end))
    },
    getSelection() {
      return selection
    },
    setSelection(start: number, end: number) {
      selection = { start: clamp(start), end: clamp(end) }
    },
    clearSelection() {
      selection = null
    },
    deleteSelection() {
      if (!selection) return false
      save()
      const start = Math.min(selection.start, selection.end)
      const end = Math.max(selection.start, selection.end)
      text = text.slice(0, start) + text.slice(end)
      offset = clamp(start)
      selection = null
      return true
    },
    insertText(value: string) {
      if (selection) this.deleteSelection()
      save()
      text = text.slice(0, offset) + value + text.slice(offset)
      offset = clamp(offset + value.length)
      return true
    },
    deleteChar() {
      if (selection) return this.deleteSelection()
      if (offset >= text.length) return false
      save()
      text = text.slice(0, offset) + text.slice(offset + 1)
      return true
    },
    moveCursorLeft() {
      selection = null
      offset = clamp(offset - 1)
      return true
    },
    moveCursorRight() {
      selection = null
      offset = clamp(offset + 1)
      return true
    },
    moveCursorUp() {
      const lineStart = text.lastIndexOf("\n", Math.max(0, offset - 1)) + 1
      if (lineStart === 0) return false
      const previousStart = text.lastIndexOf("\n", Math.max(0, lineStart - 2)) + 1
      offset = Math.max(previousStart, Math.min(lineStart - 1, previousStart + (offset - lineStart)))
      selection = null
      return true
    },
    moveCursorDown() {
      const lineStart = text.lastIndexOf("\n", Math.max(0, offset - 1)) + 1
      const next = text.indexOf("\n", offset)
      if (next === -1) return false
      const nextStart = next + 1
      const nextEnd = text.indexOf("\n", nextStart)
      offset = Math.min(nextEnd === -1 ? text.length : nextEnd, nextStart + (offset - lineStart))
      selection = null
      return true
    },
    moveWordForward() {
      selection = null
      const match = text.slice(offset).match(/^\W*\w+\W*/)
      if (!match) {
        offset = text.length
        return true
      }
      offset = clamp(offset + match[0].length)
      return true
    },
    moveWordBackward() {
      selection = null
      const match = text.slice(0, offset).match(/\w+\W*$/)
      if (!match) {
        offset = 0
        return true
      }
      offset = clamp(offset - match[0].length)
      return true
    },
    gotoLineStart() {
      selection = null
      offset = text.lastIndexOf("\n", Math.max(0, offset - 1)) + 1
      return true
    },
    gotoLineEnd() {
      selection = null
      const next = text.indexOf("\n", offset)
      offset = next === -1 ? text.length : next
      return true
    },
    gotoBufferHome() {
      selection = null
      offset = 0
      return true
    },
    gotoBufferEnd() {
      selection = null
      offset = text.length
      return true
    },
    undo() {
      const previous = history.pop()
      if (!previous) return false
      redo.push({ text, offset })
      text = previous.text
      offset = previous.offset
      selection = null
      return true
    },
    redo() {
      const next = redo.pop()
      if (!next) return false
      history.push({ text, offset })
      text = next.text
      offset = next.offset
      selection = null
      return true
    },
  }
}

function fakeChatRenderer() {
  const calls = { start: 0, update: 0, clear: 0 }
  const scrollCalls: number[] = []
  const boxes = new Map<string, any>()
  const children: any[] = []
  let container: any = null
  let selectionText = ""
  const content: any = {
    x: 0,
    y: 0,
    width: 30,
    height: 20,
    getChildren: () => children,
    findDescendantById: (id: string) => boxes.get(id),
  }
  const scrollbox: any = {
    x: 0,
    y: 0,
    width: 30,
    height: 20,
    content,
    scrollBy(delta: number) {
      scrollCalls.push(delta)
      content.y -= delta
      for (const child of children) child.y -= delta
    },
    getChildren: () => [content],
  }
  const root: any = {
    getChildren: () => [scrollbox],
    findDescendantById: (id: string) => boxes.get(id),
  }
  const renderer: any = {
    root,
    requestRender() {},
    getSelection: () => ({ getSelectedText: () => selectionText }),
    getSelectionContainer: () => container,
    startSelection(anchor: any) {
      calls.start += 1
      container = anchor.parent ?? content
    },
    updateSelection(renderable: any) {
      calls.update += 1
      if (!renderable) container = content
    },
    clearSelection() {
      calls.clear += 1
      container = null
    },
  }
  return {
    renderer,
    calls,
    scrollCalls,
    setSelectionText(text: string) {
      selectionText = text
    },
    addUser(id: string, y: number, height = 2) {
      const box: any = {
        id,
        x: 0,
        y,
        width: 30,
        height,
        selectable: true,
        parent: content,
        getChildren: () => [],
      }
      boxes.set(id, box)
      children.push(box)
      return box
    },
  }
}

type HarnessOptions = {
  route?: { type: string; sessionID?: string; id?: string; name?: string }
  status?: "idle" | "running"
  permissions?: readonly unknown[]
  questions?: readonly unknown[]
  mode?: string
  prompt?: Prompt | null
  messages?: readonly any[]
  renderer?: any
}

function harness(options: HarnessOptions = {}) {
  const state = {
    route: options.route ?? { type: "session", sessionID: "s" },
    status: options.status ?? "idle",
    permissions: options.permissions ?? [],
    questions: options.questions ?? [],
    mode: options.mode ?? "base",
    prompt: options.prompt === undefined ? null : options.prompt,
    messages: options.messages ?? [],
  }
  const dispatches: string[] = []
  const toasts: Array<{ message: string }> = []
  const events = new Map<string, Set<(event: any) => void>>()
  let layer: { commands?: Array<Record<string, any>> } | undefined

  const api = {
    location: undefined,
    theme: {
      text: {
        base: "#fff",
        muted: "#aaa",
        action: { primary: { base: "#fff" } },
        feedback: { warning: { base: "#ff0" }, info: { base: "#0ff" } },
      },
    },
    renderer: {
      requestRender() {},
      get currentFocusedEditor() {
        return state.prompt ?? undefined
      },
      ...options.renderer,
    },
    keymap: {
      layer(factory: () => any) {
        layer = factory()
      },
      mode: {
        current: () => state.mode,
      },
      dispatch(name: string) {
        dispatches.push(name)
      },
    },
    data: {
      session: {
        status: () => state.status,
        permission: { list: () => state.permissions },
        form: { list: () => state.questions },
        message: {
          list: () => state.messages,
          get: (_sessionID: string, messageID: string) => state.messages.find((message) => message.id === messageID),
        },
      },
      on(type: string, handler: (event: any) => void) {
        const handlers = events.get(type) ?? new Set()
        handlers.add(handler)
        events.set(type, handlers)
        return () => {
          handlers.delete(handler)
        }
      },
    },
    ui: {
      router: {
        current: () => state.route,
      },
      toast: {
        show(input: { message: string }) {
          toasts.push(input)
        },
      },
      slot: () => () => {},
    },
  }

  return {
    api,
    dispatches,
    toasts,
    state,
    clearLayer() {
      layer = undefined
    },
    setRoute(route: { type: string; sessionID?: string; id?: string; name?: string }) {
      state.route = route
    },
    setStatus(status: "idle" | "running") {
      state.status = status
    },
    setMode(mode: string) {
      state.mode = mode
    },
    setPrompt(prompt: Prompt | null) {
      state.prompt = prompt
    },
    press(input: KeyInput | string) {
      const key = typeof input === "string" ? { name: input } : input
      const command = (layer?.commands ?? []).find((item) => typeof item.bind === "string")
      if (!command) return 0
      const result = command.run(undefined, key)
      return result === false ? 0 : 1
    },
    emit(type: string, data: Record<string, unknown>) {
      for (const handler of [...(events.get(type) ?? [])]) handler({ data })
    },
  }
}

async function loaded(options: HarnessOptions = {}) {
  const h = harness(options)
  const cleanup = await plugin.setup(h.api as any)
  h.api.ui.slot = h.api.ui.slot
  const originalClear = h.clearLayer
  const dispose = () => {
    if (typeof cleanup === "function") cleanup()
    originalClear()
  }
  return Object.assign(h, { dispose })
}

describe("vim modes", () => {
  test("escape enters normal and session motions dispatch", async () => {
    const h = await loaded()

    expect(h.press("escape")).toBe(1)
    expect(getMode()).toBe("normal")

    h.press("j")
    h.press("k")
    expect(h.dispatches).toEqual(["session.line.down", "session.line.up"])

    h.press({ name: "g" })
    h.press({ name: "g" })
    h.press({ name: "g", shift: true })
    h.press({ name: "d", ctrl: true })
    h.press({ name: "u", ctrl: true })
    h.press("n")
    expect(h.dispatches.slice(2)).toEqual([
      "session.first",
      "session.last",
      "session.half.page.down",
      "session.half.page.up",
      "session.message.next",
    ])

    expect(h.press("i")).toBe(1)
    expect(getMode()).toBe("insert")
    expect(h.press("j")).toBe(0)
    expect(h.dispatches).toHaveLength(7)
  })

  test("does not enter while blocked, in a dialog, or outside a prompt route", async () => {
    const cases = [
      harness({ permissions: [{}] }),
      harness({ questions: [{}] }),
      harness({ mode: "modal" }),
      harness({ route: { type: "plugin", id: "x", name: "settings" } }),
    ]

    for (const h of cases) {
      await plugin.setup(h.api as any)
      expect(h.press("escape")).toBe(0)
      expect(h.toasts).toHaveLength(0)
    }
  })

  test("enters and stays normal while the session is busy", async () => {
    const h = await loaded({ status: "running" })
    expect(h.press("escape")).toBe(1)
    expect(getMode()).toBe("normal")
    expect(h.press("j")).toBe(1)
    expect(h.dispatches).toEqual(["session.line.down"])
  })

  test("normal escape interrupts a busy session", async () => {
    const h = await loaded({ status: "running" })
    h.press("escape")
    expect(h.press("escape")).toBe(1)
    expect(getMode()).toBe("normal")
    expect(h.dispatches).toEqual(["session.interrupt"])
  })

  test("normal escape stays in normal when idle", async () => {
    const h = await loaded()
    h.press("escape")
    expect(h.press("escape")).toBe(1)
    expect(getMode()).toBe("normal")
    expect(h.dispatches).toHaveLength(0)
  })

  test("normal mode enters insert only through explicit insert binds", async () => {
    const idle = await loaded()
    idle.press("escape")
    expect(idle.press("return")).toBe(1)
    expect(getMode()).toBe("normal")
    expect(idle.press({ name: "c", ctrl: true })).toBe(1)
    expect(getMode()).toBe("normal")

    for (const key of ["i", "a", "I", "A", "o", "O"]) {
      const h = await loaded({ prompt: fakePrompt("abc", 0) })
      h.press("escape")
      expect(getMode()).toBe("normal")
      expect(h.press(key)).toBe(1)
      expect(getMode()).toBe("insert")
    }
  })

  test("normal escape clears pending state without interrupting", async () => {
    const h = await loaded({ status: "running" })
    h.press("escape")
    h.press("2")
    expect(h.press("escape")).toBe(1)
    expect(getMode()).toBe("normal")
    expect(h.dispatches).toHaveLength(0)
  })

  test("visual escape does not interrupt a busy session", async () => {
    const h = await loaded({ status: "running", prompt: fakePrompt("abc", 0) })
    h.press("escape")
    h.press("v")
    expect(getMode()).toBe("visual")
    expect(h.press("escape")).toBe(1)
    expect(getMode()).toBe("normal")
    expect(h.dispatches).toHaveLength(0)
  })

  test("Ctrl+C enters normal while busy", async () => {
    const h = await loaded({ status: "running" })
    expect(h.press({ name: "c", ctrl: true })).toBe(1)
    expect(getMode()).toBe("normal")
  })

  test("exits when the route changes", async () => {
    const h = await loaded()
    h.press("escape")
    h.setRoute({ type: "home" })
    expect(h.press("j")).toBe(0)
    expect(h.dispatches).toHaveLength(0)
  })

  test("dispose removes the interceptor", async () => {
    const h = await loaded()
    h.press("escape")
    h.dispose()
    expect(h.press("j")).toBe(0)
    expect(h.dispatches).toHaveLength(0)
  })

  test("home prompt can enter normal mode", async () => {
    const h = await loaded({ route: { type: "home" }, prompt: fakePrompt("hello", 5) })
    expect(h.press("escape")).toBe(1)
    h.press("h")
    expect(h.state.prompt?.cursorOffset).toBe(4)
  })

  test("prompt motions, edits, visual mode and operators", async () => {
    const prompt = fakePrompt("alpha beta\ngamma delta", 0)
    const h = await loaded({ prompt })
    h.press("escape")

    h.press("l")
    h.press("l")
    expect(prompt.cursorOffset).toBe(2)
    h.press("0")
    expect(prompt.cursorOffset).toBe(0)
    h.press("$")
    expect(prompt.cursorOffset).toBe(10)

    h.press("0")
    h.press({ name: "d" })
    h.press({ name: "w" })
    expect(prompt.plainText).toBe("beta\ngamma delta")

    h.press({ name: "d" })
    h.press({ name: "d" })
    expect(prompt.plainText).toBe("gamma delta")

    h.press("i")
    expect(h.press("X")).toBe(0)
    prompt.insertText("X")
    expect(prompt.plainText).toBe("Xgamma delta")
    h.press("escape")

    h.press("w")
    h.press("v")
    h.press("e")
    h.press("y")
    h.press("i")
    h.press("esc")
    h.press("escape")
    h.press("p")

    expect(prompt.plainText).toBe("Xgamma delta")
    expect(h.dispatches.at(-1)).toBe("prompt.paste")
  })

  test("normal-mode p and P dispatch prompt.paste", async () => {
    const prompt = fakePrompt("text", 0)
    const h = await loaded({ prompt })
    h.press("escape")

    expect(h.press("p")).toBe(1)
    expect(h.press({ name: "P", shift: true })).toBe(1)
    expect(h.dispatches).toEqual(["prompt.paste", "prompt.paste"])

    h.press("i")
    expect(h.press("p")).toBe(0)
  })

  test("text objects and visual line delete", async () => {
    const prompt = fakePrompt('one "two three" four', 6)
    const h = await loaded({ prompt })
    h.press("escape")

    h.press("d")
    h.press("a")
    h.press('"')
    expect(prompt.plainText).toBe("one  four")

    h.press("V")
    h.press("d")
    expect(prompt.plainText).toBe("")
  })

  test("publishes normal, visual, visual-line and insert modes", async () => {
    const h = await loaded({ prompt: fakePrompt("abc", 0) })
    h.press("escape")
    expect(getMode()).toBe("normal")
    h.press("v")
    expect(getMode()).toBe("visual")
    h.press("escape")
    expect(getMode()).toBe("normal")
    h.press("V")
    expect(getMode()).toBe("visual-line")
    h.press("d")
    expect(getMode()).toBe("normal")
    h.press("i")
    expect(getMode()).toBe("insert")
  })

  test("Tab passes through in normal and insert", async () => {
    const insert = await loaded()
    expect(insert.press({ name: "tab" })).toBe(0)

    const normal = await loaded()
    normal.press("escape")
    expect(normal.press({ name: "tab" })).toBe(0)
    expect(normal.press({ name: "tab", shift: true })).toBe(0)
    expect(normal.press({ name: "backtab" })).toBe(0)
    expect(getMode()).toBe("normal")
  })

  test("normal-mode t opens the tab hydra", async () => {
    const insert = await loaded()
    expect(insert.press("t")).toBe(0)
    expect(insert.dispatches).toHaveLength(0)

    const normal = await loaded()
    normal.press("escape")
    expect(normal.press("t")).toBe(1)
    expect(normal.dispatches).toEqual(["angst.tabHydra.open"])
    expect(getMode()).toBe("normal")

    normal.press("2")
    expect(normal.press("t")).toBe(1)
    expect(normal.dispatches).toEqual(["angst.tabHydra.open"])

    const visual = await loaded({ prompt: fakePrompt("abc", 0) })
    visual.press("escape")
    visual.press("v")
    expect(visual.press("t")).toBe(1)
    expect(visual.dispatches).toEqual([])
  })

  test("Ctrl+C enters normal from insert and never exits from normal", async () => {
    const text = await loaded({ prompt: fakePrompt("draft", 0) })
    text.press("escape")
    expect(text.press({ name: "c", ctrl: true })).toBe(1)
    expect(text.dispatches).toEqual(["prompt.clear"])
    expect(getMode()).toBe("normal")

    const empty = await loaded()
    empty.press("escape")
    expect(empty.press({ name: "c", ctrl: true })).toBe(1)
    expect(getMode()).toBe("normal")
    expect(empty.dispatches).toHaveLength(0)

    const insert = await loaded({ prompt: fakePrompt("draft", 0) })
    insert.press("escape")
    insert.press("i")
    expect(insert.press({ name: "c", ctrl: true })).toBe(1)
    expect(getMode()).toBe("normal")

    const visual = await loaded({ prompt: fakePrompt("draft", 0) })
    visual.press("escape")
    visual.press("v")
    expect(visual.press({ name: "c", ctrl: true })).toBe(1)
    expect(getMode()).toBe("normal")

    const changed = await loaded()
    changed.press("escape")
    changed.setRoute({ type: "home" })
    expect(changed.press({ name: "c", ctrl: true })).toBe(1)
    expect(getMode()).toBe("normal")
    expect(changed.dispatches).toHaveLength(0)
  })

  test("Ctrl+C is consumed when normal entry is blocked", async () => {
    const cases = [
      harness({ permissions: [{}] }),
      harness({ questions: [{}] }),
      harness({ mode: "modal" }),
      harness({ route: { type: "plugin", id: "x", name: "settings" } }),
    ]

    for (const h of cases) {
      await plugin.setup(h.api as any)
      expect(h.press({ name: "c", ctrl: true })).toBe(1)
      expect(getMode()).toBe("insert")
      expect(h.dispatches).toHaveLength(0)
    }
  })

  test("chat visual selects whole turns", async () => {
    const fake = fakeChatRenderer()
    fake.addUser("u1", 1)
    fake.addUser("u2", 8)
    const messages = [
      { id: "u1", role: "user" },
      { id: "a1", role: "assistant" },
      { id: "u2", role: "user" },
      { id: "a2", role: "assistant" },
    ]
    const parts = {
      u1: [{ type: "text", text: "first" }],
      a1: [{ type: "text", text: "reply one" }],
      u2: [{ type: "text", text: "second" }],
      a2: [{ type: "text", text: "reply two" }],
    }
    const chat = new ChatVisual({
      sessionID: () => "s",
      renderer: fake.renderer,
      messages: () => messages,
      parts: (id) => parts[id as keyof typeof parts] ?? [],
      requestRender() {},
    })

    expect(chat.enter()).toBe(true)
    expect(chat.selectedText()).toBe("second\n\nreply two")
    expect(fake.calls.start).toBeGreaterThan(0)

    expect(chat.handle({ name: "k" })).toBe("stay")
    expect(chat.selectedText()).toBe("first\n\nreply one\n\nsecond\n\nreply two")
    expect(chat.handle({ name: "g" })).toBe("stay")
    expect(chat.handle({ name: "g" })).toBe("stay")
    expect(chat.selectedText()).toBe("first\n\nreply one")
    expect(chat.handle({ name: "G" })).toBe("stay")
    expect(chat.selectedText()).toBe("second\n\nreply two")
    expect(chat.handle({ name: "y" })).toBe("copy")
  })

  test("empty prompt enters contextual chat visual", async () => {
    const fake = fakeChatRenderer()
    fake.addUser("u1", 1)
    fake.addUser("u2", 8)
    const h = await loaded({
      prompt: fakePrompt("", 0),
      renderer: fake.renderer,
      messages: [
        { id: "u1", type: "user", text: "first" },
        { id: "a1", type: "assistant", content: [{ type: "text", text: "reply one" }] },
        { id: "u2", type: "user", text: "second" },
        { id: "a2", type: "assistant", content: [{ type: "text", text: "reply two" }] },
      ],
    })
    h.press("escape")
    h.press("v")
    expect(getMode()).toBe("visual-chat")
    expect(fake.calls.start).toBeGreaterThan(0)
    h.press("escape")
    expect(getMode()).toBe("normal")
    expect(fake.calls.clear).toBeGreaterThan(0)
  })

  test("V uses centered line copy with scrolling selection", async () => {
    const fake = fakeChatRenderer()
    fake.addUser("u1", 8, 5)
    fake.setSelectionText("line one\nline two")
    const h = await loaded({
      prompt: fakePrompt("", 0),
      renderer: fake.renderer,
    })
    h.press("escape")
    h.press("V")
    expect(getMode()).toBe("visual-copy")
    expect(fake.calls.start).toBeGreaterThan(0)
    expect(h.press({ name: "d", ctrl: true })).toBe(1)
    expect(fake.scrollCalls.length).toBeGreaterThan(0)
    h.press({ name: "g" })
    h.press({ name: "g" })
    h.press({ name: "G" })
    h.press("escape")
    expect(getMode()).toBe("normal")
    expect(fake.calls.clear).toBeGreaterThan(0)
  })

  test("CopyVisual copies rendered selection text", () => {
    const fake = fakeChatRenderer()
    fake.addUser("u1", 8, 5)
    fake.setSelectionText("assistant line\ncode line")
    const copy = new CopyVisual({
      renderer: fake.renderer,
      requestRender() {},
    })

    expect(copy.enter()).toBe(true)
    expect(copy.selectedText()).toBe("assistant line\ncode line")
    expect(copy.handle({ name: "j" })).toBe("stay")
    expect(fake.scrollCalls.length).toBeGreaterThan(0)
    expect(copy.handle({ name: "o" })).toBe("stay")
    expect(copy.handle({ name: "G" })).toBe("stay")
    expect(copy.handle({ name: "y" })).toBe("copy")
  })

  test("help and command line", async () => {
    const h = await loaded()
    h.press("escape")
    h.press("?")
    expect(h.toasts.some((toast) => toast.message.includes("gg/G"))).toBe(true)
    h.press(":")
    expect(h.dispatches).toHaveLength(0)
    expect(getMode()).toBe("command")
    expect(getCommand()).toBe("")
    h.press("escape")
    expect(getMode()).toBe("normal")
    expect(h.press("j")).toBe(1)
  })

  test(":q exits opencode and command-line cancellations stay in normal", async () => {
    const quit = await loaded()
    quit.press("escape")
    expect(quit.press(":")).toBe(1)
    expect(getMode()).toBe("command")
    expect(quit.press("q")).toBe(1)
    expect(getCommand()).toBe("q")
    expect(quit.press("return")).toBe(1)
    expect(quit.dispatches).toEqual(["app.exit"])
    expect(getMode()).toBe("normal")
    expect(getCommand()).toBeNull()

    const forced = await loaded()
    forced.press("escape")
    forced.press(":")
    forced.press("q")
    forced.press("!")
    expect(forced.press("return")).toBe(1)
    expect(forced.dispatches).toEqual(["app.exit"])

    const escape = await loaded()
    escape.press("escape")
    escape.press(":")
    escape.press("q")
    expect(escape.press("escape")).toBe(1)
    expect(getMode()).toBe("normal")
    expect(escape.dispatches).toHaveLength(0)

    const interrupt = await loaded()
    interrupt.press("escape")
    interrupt.press(":")
    interrupt.press("q")
    expect(interrupt.press({ name: "c", ctrl: true })).toBe(1)
    expect(getMode()).toBe("normal")
    expect(interrupt.dispatches).toHaveLength(0)
  })

  test("command line edits input and reports unknown commands", async () => {
    const insert = await loaded({ prompt: fakePrompt("", 0) })
    expect(insert.press(":")).toBe(0)

    const h = await loaded()
    h.press("escape")
    h.press(":")
    h.press("x")
    expect(getCommand()).toBe("x")
    expect(h.press({ name: "backspace" })).toBe(1)
    expect(getCommand()).toBe("")
    h.press("q")
    expect(h.press("return")).toBe(1)
    expect(h.dispatches).toEqual(["app.exit"])

    const unknown = await loaded()
    unknown.press("escape")
    unknown.press(":")
    unknown.press("x")
    expect(unknown.press("return")).toBe(1)
    expect(getMode()).toBe("normal")
    expect(unknown.dispatches).toHaveLength(0)
    expect(unknown.toasts.some((toast) => toast.message.includes("Unknown command: :x"))).toBe(true)
  })

  test("counts, linewise yank and paste dispatch", async () => {
    const prompt = fakePrompt("alpha\nbeta\ngamma", 0)
    const h = await loaded({ prompt })
    h.press("escape")

    h.press("2")
    h.press("l")
    expect(prompt.cursorOffset).toBe(2)

    h.press("0")
    h.press("y")
    h.press("y")
    h.press("p")
    expect(h.dispatches).toEqual(["prompt.paste"])
    expect(prompt.plainText).toBe("alpha\nbeta\ngamma")

    h.press("0")
    h.press("2")
    h.press("d")
    h.press("d")
    expect(prompt.plainText).toBe("gamma")
  })

  test("line-end, change and visual character operations", async () => {
    const prompt = fakePrompt("one two\nthree", 0)
    const h = await loaded({ prompt })
    h.press("escape")

    h.press({ name: "d", shift: true })
    expect(prompt.plainText).toBe("\nthree")

    h.press({ name: "c", shift: true })
    expect(h.press("Z")).toBe(0)
    prompt.insertText("Z")
    h.press("escape")
    expect(prompt.plainText).toContain("Z")

    h.press("v")
    h.press("l")
    h.press("y")
    h.press("p")
    expect(prompt.plainText).toContain("Z")
    expect(h.dispatches.at(-1)).toBe("prompt.paste")
  })

  test("visual line deletes the whole line", async () => {
    const prompt = fakePrompt("a\nb\nc", 0)
    const h = await loaded({ prompt })
    h.press("escape")
    h.press("V")
    h.press("d")
    expect(prompt.plainText).toBe("b\nc")
  })

  test("replace character", async () => {
    const prompt = fakePrompt("alpha", 0)
    const h = await loaded({ prompt })
    h.press("escape")
    h.press("2")
    h.press("r")
    h.press({ name: "x", sequence: "x" })
    expect(prompt.plainText).toBe("xxpha")
  })

  test("permission and question events exit normal mode", async () => {
    const permission = await loaded()
    permission.press("escape")
    permission.emit("permission.asked", { sessionID: "s" })
    expect(permission.press("j")).toBe(0)

    const question = await loaded()
    question.press("escape")
    question.emit("form.created", { form: { sessionID: "s" } })
    expect(question.press("j")).toBe(0)
  })
})

describe("vim mode state", () => {
  test("is shared across reloaded module instances", async () => {
    const reloaded = await import(
      "../domains/agents/opencode/config/plugins/session-nav/vim-mode.ts?reloaded=1"
    )
    const seen: string[] = []
    const off = reloaded.subscribeMode((mode: string) => seen.push(mode))
    publishMode("normal")
    expect(seen).toEqual(["normal"])
    off()
    publishMode("insert")
    expect(seen).toEqual(["normal"])
    expect(getMode()).toBe("insert")
  })

  test("publishMode notifies active listeners", () => {
    const seen: string[] = []
    const off = subscribeMode((mode) => seen.push(mode))
    publishMode("visual")
    publishMode("insert")
    off()
    expect(seen).toEqual(["visual", "insert"])
  })

  test("publishCommand notifies active listeners", () => {
    const seen: Array<string | null> = []
    const off = subscribeCommand((command) => seen.push(command))
    publishCommand("q")
    expect(getCommand()).toBe("q")
    publishCommand(null)
    off()
    expect(seen).toEqual(["q", null])
    expect(getCommand()).toBeNull()
  })
})
