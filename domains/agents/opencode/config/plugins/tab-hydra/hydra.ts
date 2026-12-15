export type HydraKey = {
  name: string
  ctrl?: boolean
  shift?: boolean
  meta?: boolean
  super?: boolean
  hyper?: boolean
}

export type TabAction =
  | { type: "previous" }
  | { type: "next" }
  | { type: "move"; delta: -1 | 1 }
  | { type: "new" }
  | { type: "close" }
  | { type: "select"; index: number }
  | { type: "last" }

export type HydraKeyResult =
  | { type: "exit" }
  | { type: "hint" }
  | { type: "action"; action: TabAction }
  | { type: "none" }

export type TabPort = {
  list: () => readonly { sessionID: string; active?: boolean }[]
  focus: (sessionID: string) => boolean
  move: (sessionID: string, index: number) => boolean
  dispatch: (command: string) => void
}

export const HINT_LINES = [
  { key: "h", label: "Previous tab" },
  { key: "l", label: "Next tab" },
  { key: "H", label: "Move tab left" },
  { key: "L", label: "Move tab right" },
  { key: "n", label: "New tab" },
  { key: "x", label: "Close tab" },
  { key: "1-9", label: "Select tab" },
  { key: "=", label: "Last tab" },
  { key: "?", label: "Toggle hint" },
  { key: "Esc", label: "Exit" },
] as const

const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("")
const SHIFTED_LETTERS = LETTERS.map((key) => `shift+${key}`)
const DIGITS = "0123456789".split("")
const PUNCTUATION = [
  "$",
  "^",
  '"',
  "'",
  "`",
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  "?",
  ":",
  "=",
  "shift+4",
  "shift+6",
  "shift+'",
  "shift+;",
  "shift+/",
]
const SPECIAL = [
  "escape",
  "ctrl+[",
  "ctrl+c",
  "return",
  "tab",
  "shift+tab",
  "space",
  "backspace",
  "delete",
  "up",
  "down",
  "left",
  "right",
  "home",
  "end",
  "pageup",
  "pagedown",
]

export const HYDRA_BINDING_KEYS = [
  ...new Set([...LETTERS, ...SHIFTED_LETTERS, ...DIGITS, ...PUNCTUATION, ...SPECIAL]),
].join(",")

export function resolveKey(key: HydraKey): HydraKeyResult {
  const name = key.name
  if (name === "escape" || (key.ctrl && name === "[")) return { type: "exit" }
  if (key.ctrl && name === "c") return { type: "exit" }
  if (key.ctrl || key.meta || key.super || key.hyper) return { type: "none" }
  if (name === "?" || (key.shift && name === "/")) return { type: "hint" }
  if (name === "h" && !key.shift) return { type: "action", action: { type: "previous" } }
  if (name === "l" && !key.shift) return { type: "action", action: { type: "next" } }
  if (name === "H" || (key.shift && name === "h")) return { type: "action", action: { type: "move", delta: -1 } }
  if (name === "L" || (key.shift && name === "l")) return { type: "action", action: { type: "move", delta: 1 } }
  if (name === "n" && !key.shift) return { type: "action", action: { type: "new" } }
  if (name === "x" && !key.shift) return { type: "action", action: { type: "close" } }
  if (/^[1-9]$/.test(name)) return { type: "action", action: { type: "select", index: Number(name) - 1 } }
  if (name === "=") return { type: "action", action: { type: "last" } }
  return { type: "none" }
}

export function runAction(action: TabAction, tabs: TabPort) {
  const list = tabs.list()
  const activeIndex = list.findIndex((tab) => tab.active)

  switch (action.type) {
    case "previous":
    case "next": {
      if (list.length === 0) return
      const delta = action.type === "next" ? 1 : -1
      const index =
        activeIndex === -1
          ? delta === 1
            ? 0
            : list.length - 1
          : (activeIndex + delta + list.length) % list.length
      const tab = list[index]
      if (tab) tabs.focus(tab.sessionID)
      return
    }
    case "move": {
      if (activeIndex === -1) return
      const target = Math.max(0, Math.min(list.length - 1, activeIndex + action.delta))
      if (target === activeIndex) return
      const tab = list[activeIndex]
      if (tab) tabs.move(tab.sessionID, target)
      return
    }
    case "new":
      tabs.dispatch("session.new")
      return
    case "close":
      tabs.dispatch("session.tab.close")
      return
    case "select": {
      const tab = list[action.index]
      if (tab) tabs.focus(tab.sessionID)
      return
    }
    case "last": {
      const tab = list.at(-1)
      if (tab) tabs.focus(tab.sessionID)
      return
    }
  }
}
