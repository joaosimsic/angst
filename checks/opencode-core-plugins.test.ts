import { expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { controlLevel, createCavemanPlugin, readLevel, rules, writeLevel } from "../domains/agents/opencode/config/plugins/caveman/index.ts"
import { createRtkPlugin, rewriteCommand } from "../domains/agents/opencode/config/plugins/rtk/index.ts"

test("caveman toggles and persists levels", () => {
  const dir = mkdtempSync(join(tmpdir(), "caveman-"))
  const file = join(dir, "state", "caveman.json")
  try {
    expect(readLevel(file)).toBe("full")
    expect(controlLevel("full", "")).toBe("off")
    expect(controlLevel("off", "")).toBe("full")
    expect(controlLevel("full", " LITE ")).toBe("lite")
    expect(controlLevel("full", "bad")).toBe("full")
    writeLevel(file, "ultra")
    expect(readLevel(file)).toBe("ultra")
    expect(rules("off")).toContain("off")
    expect(rules("ultra")).toContain("abbreviate aggressively")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("caveman plugin registers command and injects context", async () => {
  const dir = mkdtempSync(join(tmpdir(), "caveman-"))
  const file = join(dir, "caveman.json")
  try {
    const definitions: any[] = []
    const hooks: Array<(event: { system: any[] }) => void> = []
    const prompts: any[] = []
    const plugin = createCavemanPlugin(file)
    await plugin.setup({
      command: {
        async transform(callback) {
          callback({
            add(definition: any) {
              definitions.push(definition)
            },
          })
        },
      },
      session: {
        async hook(_name, callback) {
          hooks.push(callback)
        },
        async prompt(input) {
          prompts.push(input)
        },
      },
    })
    expect(definitions[0].name).toBe("caveman")
    await definitions[0].execute({
      sessionID: "s1",
      prompt: { text: "lite" },
      delivery: "steer",
    })
    expect(readLevel(file)).toBe("lite")
    expect(prompts[0].text).toContain("Caveman level: lite")
    const event = { system: [] as any[] }
    hooks[0](event)
    expect(event.system[0].text).toContain("Caveman level: lite")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("rtk rewrites shell commands and ignores failures", () => {
  const calls: Array<{ command: string; args: string[] }> = []
  const run = ((command: string, args: string[]) => {
    calls.push({ command, args })
    if (command === "which") return { status: 0, stdout: "/bin/rtk" }
    if (args.join(" ") === "rewrite git status") return { status: 0, stdout: "rtk git status" }
    if (args.join(" ") === "rewrite git diff") return { status: 3, stdout: "rtk git diff" }
    if (args.join(" ") === "rewrite bad") return { status: 1, stdout: "" }
    return { status: 1, stdout: "" }
  }) as any
  expect(rewriteCommand("git status", run)).toBe("rtk git status")
  expect(rewriteCommand("git diff", run)).toBe("rtk git diff")
  expect(rewriteCommand("bad", run)).toBeUndefined()

  let hook: ((event: any) => void) | undefined
  const plugin = createRtkPlugin(run)
  return plugin
    .setup({
      tool: {
        async hook(_name, callback) {
          hook = callback
        },
      },
    })
    .then(() => {
      expect(hook).toBeDefined()
      const event = { tool: "shell", input: { command: "git status" } }
      hook!(event)
      expect(event.input.command).toBe("rtk git status")
      const bash = { tool: "read", input: { command: "git status" } }
      hook!(bash)
      expect(bash.input.command).toBe("git status")
      expect(calls.filter((call) => call.command === "which")).toHaveLength(1)
    })
})
