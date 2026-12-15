import { expect, test } from "bun:test"
import { createRestartPlugin, scheduleRestart } from "../domains/agents/opencode/config/plugins/restart/index.ts"

function fakeRun(status = 0, stdout = "", stderr = "") {
  const calls: Array<{ command: string; args: string[] }> = []
  const run = ((command: string, args: string[]) => {
    calls.push({ command, args: [...args] })
    return { status, stdout, stderr, error: undefined }
  }) as any
  return { run, calls }
}

test("schedules restart through systemd-run and service restart", () => {
  const fake = fakeRun()
  const result = scheduleRestart({ run: fake.run, now: () => 123, random: () => 0.5 })
  expect(result.ok).toBe(true)
  expect(fake.calls).toHaveLength(1)
  expect(fake.calls[0].command).toBe("systemd-run")
  expect(fake.calls[0].args).toContain("--user")
  expect(fake.calls[0].args).toContain("opencode")
  expect(fake.calls[0].args).toContain("service")
  expect(fake.calls[0].args).toContain("restart")
  expect(fake.calls[0].args).toContain("opencode-restart-123-500000")
})

test("surfaces systemd-run failures", () => {
  const fake = fakeRun(1, "", "Failed to connect to bus")
  const result = scheduleRestart({ run: fake.run, now: () => 1 })
  expect(result).toEqual({ ok: false, error: "Failed to connect to bus" })
})

test("registers the restart command", async () => {
  const fake = fakeRun()
  const definitions: any[] = []
  const synthetic: any[] = []
  const plugin = createRestartPlugin({ run: fake.run, now: () => 1, random: () => 0 })
  await plugin.setup({
    command: {
      async transform(callback) {
        callback({
          add(definition) {
            definitions.push(definition)
          },
        })
      },
    },
    session: {
      async synthetic(input) {
        synthetic.push(input)
      },
    },
  })
  expect(definitions).toHaveLength(1)
  expect(definitions[0].name).toBe("restart")
  expect(definitions[0].description).toContain("shared OpenCode service")
  await definitions[0].execute({ sessionID: "s1" })
  expect(fake.calls).toHaveLength(1)
  expect(synthetic).toEqual([
    { sessionID: "s1", text: "Restart requested. The shared OpenCode service is restarting." },
  ])
})
