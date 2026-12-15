type HydraState = {
  active: boolean
  listeners: Set<(active: boolean) => void>
}

const key = Symbol.for("angst.opencode.tab-hydra")
const root = globalThis as unknown as { [key: symbol]: HydraState | undefined }
const state = (root[key] ??= { active: false, listeners: new Set() })

export function getHydraActive() {
  return state.active
}

export function setHydraActive(active: boolean) {
  if (state.active === active) return
  state.active = active
  for (const listener of [...state.listeners]) {
    try {
      listener(active)
    } catch {}
  }
}

export function subscribeHydra(listener: (active: boolean) => void) {
  state.listeners.add(listener)
  return () => {
    state.listeners.delete(listener)
  }
}
