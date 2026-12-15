import type { Mode } from "./vim-core.ts"

export type VimMode = Mode | "visual-chat" | "visual-copy"

type ModeState = {
  current: VimMode
  listeners: Set<(mode: VimMode) => void>
}

const key = Symbol.for("angst.opencode.vim-mode")
const root = globalThis as unknown as { [key: symbol]: ModeState | undefined }
const state = (root[key] ??= { current: "insert", listeners: new Set() })

export function getMode() {
  return state.current
}

export function publishMode(mode: VimMode) {
  state.current = mode
  for (const listener of [...state.listeners]) {
    try {
      listener(mode)
    } catch {}
  }
}

export function subscribeMode(listener: (mode: VimMode) => void) {
  state.listeners.add(listener)
  return () => {
    state.listeners.delete(listener)
  }
}
