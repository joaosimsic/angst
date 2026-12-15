import { describe, expect, test } from "bun:test"
import {
  HINT_LINES,
  HYDRA_BINDING_KEYS,
  resolveKey,
  runAction,
  type TabPort,
} from "../domains/agents/opencode/config/plugins/tab-hydra/hydra.ts"
import {
  getHydraActive,
  setHydraActive,
  subscribeHydra,
} from "../domains/agents/opencode/config/plugins/tab-hydra/hydra-mode.ts"

type Tab = { sessionID: string; active?: boolean }

function fakeTabs(initial: string[], active = initial[0]) {
  let tabs: Tab[] = initial.map((sessionID) => ({ sessionID, active: sessionID === active }))
  const operations: string[] = []

  const sync = () => {
    tabs = tabs.map((tab) => ({ ...tab, active: tab.sessionID === active }))
  }

  const api: TabPort = {
    list: () => tabs,
    focus(sessionID) {
      operations.push(`focus:${sessionID}`)
      if (!tabs.some((tab) => tab.sessionID === sessionID)) return false
      active = sessionID
      sync()
      return true
    },
    move(sessionID, index) {
      operations.push(`move:${sessionID}:${index}`)
      const from = tabs.findIndex((tab) => tab.sessionID === sessionID)
      if (from === -1) return false
      const next = [...tabs]
      const [tab] = next.splice(from, 1)
      next.splice(Math.max(0, Math.min(index, next.length)), 0, tab)
      tabs = next
      sync()
      return true
    },
    dispatch(command) {
      operations.push(`dispatch:${command}`)
    },
  }

  return {
    api,
    operations,
    ids: () => tabs.map((tab) => tab.sessionID),
    active: () => active,
  }
}

describe("tab hydra key map", () => {
  test("maps navigation, moves, mutations, selection, hint, and exit", () => {
    expect(resolveKey({ name: "h" })).toEqual({ type: "action", action: { type: "previous" } })
    expect(resolveKey({ name: "l" })).toEqual({ type: "action", action: { type: "next" } })
    expect(resolveKey({ name: "H" })).toEqual({ type: "action", action: { type: "move", delta: -1 } })
    expect(resolveKey({ name: "h", shift: true })).toEqual({ type: "action", action: { type: "move", delta: -1 } })
    expect(resolveKey({ name: "L" })).toEqual({ type: "action", action: { type: "move", delta: 1 } })
    expect(resolveKey({ name: "l", shift: true })).toEqual({ type: "action", action: { type: "move", delta: 1 } })
    expect(resolveKey({ name: "n" })).toEqual({ type: "action", action: { type: "new" } })
    expect(resolveKey({ name: "x" })).toEqual({ type: "action", action: { type: "close" } })
    expect(resolveKey({ name: "1" })).toEqual({ type: "action", action: { type: "select", index: 0 } })
    expect(resolveKey({ name: "9" })).toEqual({ type: "action", action: { type: "select", index: 8 } })
    expect(resolveKey({ name: "=" })).toEqual({ type: "action", action: { type: "last" } })
    expect(resolveKey({ name: "?" })).toEqual({ type: "hint" })
    expect(resolveKey({ name: "/", shift: true })).toEqual({ type: "hint" })
    expect(resolveKey({ name: "escape" })).toEqual({ type: "exit" })
    expect(resolveKey({ name: "c", ctrl: true })).toEqual({ type: "exit" })
    expect(resolveKey({ name: "j" })).toEqual({ type: "none" })
    expect(resolveKey({ name: "h", ctrl: true })).toEqual({ type: "none" })
  })

  test("registers every head, exit chord, and hint key", () => {
    const keys = new Set(HYDRA_BINDING_KEYS.split(","))
    for (const key of ["h", "l", "shift+h", "shift+l", "n", "x", "1", "9", "=", "?", "escape", "ctrl+c"]) {
      expect(keys.has(key)).toBe(true)
    }
    expect(HINT_LINES.map((line) => line.key)).toEqual(["h", "l", "H", "L", "n", "x", "1-9", "=", "?", "Esc"])
  })
})

describe("tab hydra actions", () => {
  test("cycles tabs with wraparound", () => {
    const h = fakeTabs(["a", "b", "c"], "b")
    runAction({ type: "previous" }, h.api)
    expect(h.active()).toBe("a")
    runAction({ type: "previous" }, h.api)
    expect(h.active()).toBe("c")
    runAction({ type: "next" }, h.api)
    expect(h.active()).toBe("a")
    expect(h.operations).toEqual(["focus:a", "focus:c", "focus:a"])
  })

  test("moves the active tab left or right within bounds", () => {
    const h = fakeTabs(["a", "b", "c"], "b")
    runAction({ type: "move", delta: -1 }, h.api)
    expect(h.ids()).toEqual(["b", "a", "c"])
    runAction({ type: "move", delta: 1 }, h.api)
    expect(h.ids()).toEqual(["a", "b", "c"])
    runAction({ type: "move", delta: -1 }, h.api)
    runAction({ type: "move", delta: -1 }, h.api)
    expect(h.operations).toEqual(["move:b:0", "move:b:1", "move:b:0"])
  })

  test("creates, closes, selects, and jumps to the last tab", () => {
    const h = fakeTabs(["a", "b", "c"], "b")
    runAction({ type: "new" }, h.api)
    expect(h.operations.at(-1)).toBe("dispatch:session.new")
    runAction({ type: "select", index: 2 }, h.api)
    expect(h.active()).toBe("c")
    runAction({ type: "last" }, h.api)
    expect(h.active()).toBe("c")
    runAction({ type: "select", index: 8 }, h.api)
    expect(h.active()).toBe("c")
    runAction({ type: "close" }, h.api)
    expect(h.operations.at(-1)).toBe("dispatch:session.tab.close")
    expect(h.ids()).toEqual(["a", "b", "c"])
    runAction({ type: "last" }, h.api)
    expect(h.active()).toBe("c")
  })

  test("handles an empty tab list without throwing", () => {
    const h = fakeTabs([], "")
    for (const action of [
      { type: "previous" },
      { type: "next" },
      { type: "move", delta: 1 },
      { type: "close" },
      { type: "select", index: 0 },
      { type: "last" },
    ] as const) {
      expect(() => runAction(action, h.api)).not.toThrow()
    }
  })
})

describe("hydra active state", () => {
  test("is shared across reloaded module instances", async () => {
    const reloaded = await import(
      "../domains/agents/opencode/config/plugins/tab-hydra/hydra-mode.ts?reloaded=1"
    )
    const seen: boolean[] = []
    const off = reloaded.subscribeHydra((active: boolean) => seen.push(active))
    setHydraActive(true)
    expect(getHydraActive()).toBe(true)
    expect(reloaded.getHydraActive()).toBe(true)
    expect(seen).toEqual([true])
    off()
    setHydraActive(false)
    expect(seen).toEqual([true])
    expect(reloaded.getHydraActive()).toBe(false)
  })
})
