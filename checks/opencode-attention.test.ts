import { expect, test } from "bun:test"
import { createBell } from "../domains/agents/opencode/config/plugins/attention/bell.ts"
import { createAttentionPlugin } from "../domains/agents/opencode/config/plugins/attention/tui.ts"

function harness() {
  let rings = 0
  let time = 0
  const bell = createBell({
    ring: () => {
      rings += 1
    },
    now: () => time,
  })
  return {
    bell,
    count: () => rings,
    advance: (ms: number) => {
      time += ms
    },
  }
}

test("rings on permission and form requests", () => {
  const h = harness()
  expect(h.bell.handle("permission.asked")).toBe(true)
  expect(h.count()).toBe(1)
  h.advance(1000)
  expect(h.bell.handle("form.created")).toBe(true)
  expect(h.count()).toBe(2)
})

test("rings when an execution succeeds or fails", () => {
  const h = harness()
  expect(h.bell.handle("session.execution.succeeded")).toBe(true)
  expect(h.count()).toBe(1)
  h.advance(1000)
  expect(h.bell.handle("session.execution.failed")).toBe(true)
  expect(h.count()).toBe(2)
})

test("cooldown and unrelated events do not ring", () => {
  const h = harness()
  expect(h.bell.handle("message.updated" as any)).toBe(false)
  expect(h.bell.handle("session.execution.succeeded")).toBe(true)
  expect(h.bell.handle("permission.asked")).toBe(false)
  h.advance(1000)
  expect(h.bell.handle("permission.asked")).toBe(true)
  expect(h.count()).toBe(2)
})

test("plugin subscribes for attention events and cleans up", () => {
  const handlers = new Map<string, Set<(event: unknown) => void>>()
  const offs: string[] = []
  const plugin = createAttentionPlugin({
    handle: (type: string) => {
      offs.push(type)
      return true
    },
    ringBell: () => true,
  })
  const context = {
    data: {
      on(type: string, handler: (event: unknown) => void) {
        const set = handlers.get(type) ?? new Set()
        set.add(handler)
        handlers.set(type, set)
        return () => set.delete(handler)
      },
    },
  }
  const cleanup = plugin.setup(context)!
  for (const [, set] of handlers) for (const handler of set) handler(undefined)
  expect(offs).toEqual(["permission.asked", "form.created", "session.execution.failed", "session.execution.succeeded"])
  cleanup()
  expect([...handlers.values()].every((set) => set.size === 0)).toBe(true)
})
