import type { Mode } from "./vim-core.ts"

export type VimMode = Mode | "visual-chat" | "visual-copy" | "command"

type ModeState = {
  current: VimMode
  command: string | null
  listeners: Set<(mode: VimMode) => void>
  commandListeners: Set<(command: string | null) => void>
}

const key = Symbol.for("angst.opencode.vim-mode")
const root = globalThis as unknown as { [key: symbol]: ModeState | undefined }
const state = (root[key] ??= {
  current: "insert",
  command: null,
  listeners: new Set(),
  commandListeners: new Set(),
})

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

export function getCommand() {
  return state.command
}

export function publishCommand(command: string | null) {
  state.command = command
  for (const listener of [...state.commandListeners]) {
    try {
      listener(command)
    } catch {}
  }
}

export function subscribeCommand(listener: (command: string | null) => void) {
  state.commandListeners.add(listener)
  return () => {
    state.commandListeners.delete(listener)
  }
}
